// Define the procedural pack, part hierarchy, materials and module parameters.
/**
 * vehicles-kit shared modeling: a coloured triangle builder and the `defineAsset` wrapper every module uses.
 *
 * Rules of the pack (the template kit's pack loader relies on them):
 * - every mesh has `position`, `normal` and `color` (linear) and uses `MeshStandardMaterial({ vertexColors: true })`
 *   (lit) or `MeshBasicMaterial({ vertexColors: true })` (unlit: lamps and glows);
 * - a surface a game recolours at run time is its own mesh with white vertex colours and `material.color` set
 *   (`material.name` is "paint" for body paint, "light" for lamps);
 * - metres, +Y up, front +Z, origin on the ground at the centre. Facing +Z, the asset's left is +X.
 */
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Material,
  type Object3D
} from "three";
import type {
  ProceduralAssetContextV1,
  ProceduralAssetInfoV1,
  ProceduralAssetInstanceV1,
  ProceduralAssetPresentationV1,
  ProceduralParameterDefinition,
  ProceduralParameterIcon,
  ProceduralParameterValues
} from "@playdrop/procedural";

/** Keep the cabin and its occupants visible through a closed multisampled pane. */
export const paneCoverage = 0.5;

export type Style = "lowpoly" | "voxel";

export const PACK = {
  id: "vehicles-kit",
  title: "PlayDrop Vehicles Kit",
  sourceProject: "playdrop-templates/packs/vehicles-kit"
} as const;
// In a template this resolves to the version in its generated pack pin.
import { fitTrafficBounds } from "./fit-traffic-bounds";
import { readPanelText } from "./panel-text";
import { version as PACK_VERSION } from "../pack.json";

export { Shape, mergeColored, type Vec3 } from "./shape";
import type { Shape } from "./shape";

/** Deterministic 0..1 values from a seed. */
export function random(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) + 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixedState = Math.imul(state ^ (state >>> 15), 1 | state);
    mixedState =
      (mixedState + Math.imul(mixedState ^ (mixedState >>> 7), 61 | mixedState)) ^ mixedState;
    return ((mixedState ^ (mixedState >>> 14)) >>> 0) / 4294967296;
  };
}

/** Darker (< 1) or lighter (> 1) version of a #rrggbb colour. */
export function shade(color: string, factor: number): string {
  const packedColor = Number.parseInt(color.slice(1), 16);
  return `#${[16, 8, 0]
    .map((shift) =>
      Math.max(0, Math.min(255, Math.round(((packedColor >> shift) & 255) * factor)))
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;
}

export const snap = (value: number, grid: number): number =>
  Math.max(grid, Math.round(value / grid) * grid);

/** The object tree of one built asset: named parts, sockets and the materials it owns. */
export class Assembly {
  readonly root = new Group();
  triangles = 0;
  readonly parts: Record<string, Object3D> = {};
  readonly sockets: Record<string, Object3D> = {};
  private readonly owned: Array<{ dispose(): void }> = [];
  private litMaterial: MeshStandardMaterial | null = null;
  private unlitMaterial: MeshBasicMaterial | null = null;

  constructor(
    private readonly roughness: number,
    private readonly metalness: number
  ) {}

  part(name: string, parent: Object3D = this.root, x = 0, y = 0, z = 0): Group {
    const group = new Group();
    group.name = name;
    group.position.set(x, y, z);
    parent.add(group);
    this.parts[name] = group;
    return group;
  }

  socket(name: string, x: number, y: number, z: number, parent: Object3D = this.root): Group {
    const group = new Group();
    group.name = name;
    group.position.set(x, y, z);
    parent.add(group);
    this.sockets[name] = group;
    return group;
  }

  private add(parent: Object3D, shape: Shape, material: Material, name: string): Mesh | null {
    if (shape.empty) return null;
    this.triangles += shape.mark() / 3;
    const geometry = shape.build();
    this.owned.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** Fixed-colour lit surfaces. */
  lit(parent: Object3D, shape: Shape): Mesh | null {
    if (!this.litMaterial) {
      this.litMaterial = new MeshStandardMaterial({
        vertexColors: true,
        roughness: this.roughness,
        metalness: this.metalness
      });
      this.owned.push(this.litMaterial);
    }
    return this.add(parent, shape, this.litMaterial, "lit");
  }

  /** A closed blue pane with depth-writing sample coverage, using the opaque standard render pass. */
  glazing(parent: Object3D, shape: Shape): Mesh | null {
    const material = this.own(
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.23,
        metalness: 0.08,
        alphaToCoverage: true,
        opacity: paneCoverage
      })
    );
    const pane = this.add(parent, shape, material, "glass");
    if (pane) pane.castShadow = pane.receiveShadow = false;
    return pane;
  }

  /** Fixed-colour unlit surfaces: lamps, glows. */
  unlit(parent: Object3D, shape: Shape): Mesh | null {
    if (!this.unlitMaterial) {
      this.unlitMaterial = new MeshBasicMaterial({ vertexColors: true });
      this.owned.push(this.unlitMaterial);
    }
    const mesh = this.add(parent, shape, this.unlitMaterial, "unlit");
    if (mesh) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
    return mesh;
  }

  /** A lit surface a game recolours: build `shape` in white ("#ffffff"); the colour lives on the material. */
  paint(
    parent: Object3D,
    shape: Shape,
    color: string,
    roughness = 0.42,
    metalness = 0.25
  ): Mesh | null {
    const material = new MeshStandardMaterial({ vertexColors: true, color, roughness, metalness });
    material.name = "paint";
    this.owned.push(material);
    return this.add(parent, shape, material, "paint");
  }

  /** An unlit surface a game recolours (brake lights, light bars, bands): white shape, colour on the material. */
  light(parent: Object3D, shape: Shape, color: string): Mesh | null {
    const material = new MeshBasicMaterial({ vertexColors: true, color });
    material.name = "light";
    this.owned.push(material);
    const mesh = this.add(parent, shape, material, "light");
    if (mesh) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
    return mesh;
  }

  own<T extends { dispose(): void }>(item: T): T {
    this.owned.push(item);
    return item;
  }

  dispose(): void {
    for (const item of this.owned) item.dispose();
    this.owned.length = 0;
    this.root.clear();
    this.litMaterial = this.unlitMaterial = null;
    for (const key of Object.keys(this.parts)) delete this.parts[key];
    for (const key of Object.keys(this.sockets)) delete this.sockets[key];
    this.triangles = 0;
  }
}

// ---- parameter helpers ---------------------------------------------------------------------------------------

export const WHITE = "#ffffff";

// Declare a numeric parameter.
export function num(
  label: string,
  value: number,
  min: number,
  max: number,
  step: number,
  icon: ProceduralParameterIcon = "size",
  unit?: string
): ProceduralParameterDefinition {
  return {
    type: "number",
    label,
    default: value,
    min,
    max,
    step,
    affects: "geometry",
    presentation: { icon, control: "slider", ...(unit ? { unit } : {}) }
  };
}

// Declare a colour parameter.
export function col(label: string, value: string): ProceduralParameterDefinition {
  return {
    type: "color",
    label,
    default: value,
    affects: "material",
    presentation: { icon: "color", control: "color" }
  };
}

// Declare a choice parameter.
export function sel(
  label: string,
  value: string,
  options: readonly string[],
  icon: ProceduralParameterIcon = "variation"
): ProceduralParameterDefinition {
  return {
    type: "select",
    label,
    default: value,
    options: [...options],
    affects: "geometry",
    presentation: { icon, control: options.length <= 3 ? "segmented" : "select" }
  };
}

// Declare a toggle parameter.
export function flag(label: string, value: boolean): ProceduralParameterDefinition {
  return {
    type: "boolean",
    label,
    default: value,
    affects: "geometry",
    presentation: { icon: "toggle", control: "toggle" }
  };
}

export const STYLE = sel("Style", "lowpoly", ["lowpoly", "voxel"], "material");
export const SEED = num("Seed", 1, 0, 9999, 1, "variation");

type Values = Record<string, number | string | boolean>;

export interface AssetSpec {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly parameters: Readonly<Record<string, ProceduralParameterDefinition>>;
  readonly presentation?: ProceduralAssetPresentationV1;
  readonly roughness?: number;
  readonly metalness?: number;
  /** Fills `assembly` for these values. Called again, on a fresh assembly, whenever a parameter changes. */
  // Version 1 procedural manifests have no free-text control. The city supplies this
  // string in its ordinary parameter bag; editors still get the SDK's standard controls.
  panelText?(value: string): string;
  defaults?(values: Values, changed: ReadonlySet<string>, touched: ReadonlySet<string>): void;
  build(assembly: Assembly, values: Values, touched: ReadonlySet<string>): void;
  /** Optional idle motion (a pickup that spins). */
  update?(root: Object3D, elapsed: number): void;
}

function accept(
  definition: ProceduralParameterDefinition,
  value: unknown
): number | string | boolean | undefined {
  if (definition.type === "number")
    return typeof value === "number" && Number.isFinite(value)
      ? Math.min(definition.max, Math.max(definition.min, value))
      : undefined;
  if (definition.type === "boolean") return typeof value === "boolean" ? value : undefined;
  if (definition.type === "color")
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
  if (definition.type === "select")
    return typeof value === "string" &&
      definition.options.some(
        (option) => (typeof option === "string" ? option : option.value) === value
      )
      ? value
      : undefined;
  return undefined;
}

/** Turns a spec into a `playdrop-procedural@1` module: `info` and `create(context)`. */
export function defineAsset(spec: AssetSpec): {
  info: ProceduralAssetInfoV1;
  create(context?: ProceduralAssetContextV1): ProceduralAssetInstanceV1;
} {
  const info: ProceduralAssetInfoV1 = assetDescription(spec);
  return {
    info,
    create(context: ProceduralAssetContextV1 = {}): ProceduralAssetInstanceV1 {
      const values: Values = {};
      for (const [id, definition] of Object.entries(spec.parameters))
        values[id] = definition.default as number | string | boolean;
      const touched = new Set<string>();
      const apply = (incoming: Partial<ProceduralParameterValues> | undefined): void => {
        const changed = new Set<string>();
        for (const [id, value] of Object.entries(incoming ?? {})) {
          if (id === "words" && spec.panelText) {
            const words = readPanelText(value);
            if (words === undefined) delete values.words;
            else values.words = words;
            continue;
          }
          const definition = spec.parameters[id];
          if (!definition) continue;
          const input = id === "spoiler" && typeof value === "boolean" ? (value ? "wing" : "none")
            : id === "number" && Number.isInteger(value) ? String(value) : value;
          const accepted = id === "glow" && typeof input === "string" && /^#[0-9a-f]{6}$/i.test(input) ? input : accept(definition, input);
          if (accepted !== undefined) {
            values[id] = accepted;
            changed.add(id);
            touched.add(id);
          } else {
            touched.delete(id);
            values[id] = definition.default as number | string | boolean;
          }
        }
        spec.defaults?.(values, changed, touched);
      };
      apply(context.parameters);
      const object = new Group();
      object.name = spec.id;
      const parts: Record<string, Object3D> = {};
      const sockets: Record<string, Object3D> = {};
      let assembly: Assembly | null = null;
      let elapsed = 0;
      const rebuild = (): void => {
        assembly?.dispose();
        object.clear();
        assembly = new Assembly(spec.roughness ?? 0.8, spec.metalness ?? 0.05);
        spec.build(assembly, values, touched);
        if (values.lod === "mid" || values.lod === "far")
          fitTrafficBounds(assembly.root, values, touched, () => {
            const near = new Assembly(spec.roughness ?? 0.8, spec.metalness ?? 0.05);
            try {
              spec.build(near, {...values, lod:"near"}, touched);
              return near;
            } catch (error) { near.dispose(); throw error; }
          });
        object.add(assembly.root);
        for (const key of Object.keys(parts)) delete parts[key];
        for (const key of Object.keys(sockets)) delete sockets[key];
        Object.assign(parts, assembly.parts);
        Object.assign(sockets, assembly.sockets);
        spec.update?.(assembly.root, elapsed);
      };
      rebuild();
      return {
        object,
        capabilities: {
          controls: {
            parameters: spec.parameters,
            values: () => ({ ...values }),
            configure(next) {
              apply(next);
              rebuild();
            }
          },
          selection: { parts, sockets }
        },
        reset() {
          elapsed = 0;
          if (assembly) spec.update?.(assembly.root, 0);
        },
        update(delta: number) {
          elapsed += delta;
          if (assembly) spec.update?.(assembly.root, elapsed);
        },
        dispose() {
          assembly?.dispose();
          assembly = null;
          object.clear();
        }
      };
    }
  };
}

export const str = (values: Values, id: string): string => String(values[id]);
export const val = (values: Values, id: string): number => Number(values[id]);
export const on = (values: Values, id: string): boolean => values[id] === true;
export const styleOf = (values: Values): Style => (values.style === "voxel" ? "voxel" : "lowpoly");
export type { Values };

  function assetDescription(spec: AssetSpec): ProceduralAssetInfoV1 {
  return {
    protocol: "playdrop-procedural@1",
    id: spec.id,
    title: spec.title,
    version: PACK_VERSION,
    kind: "model",
    summary: spec.summary,
    tags: spec.tags,
    pack: PACK,
    sourceEntry: `src/assets/${spec.id}.ts`,
    distFile: `dist/${spec.id}.mjs`,
    requirements: { renderer: "webgl", three: "0.183.2" },
    presentation: spec.presentation ?? {
      scene: "outdoor",
      camera: { azimuth: 35, elevation: 22, padding: 1.15 }
    }
  };
}
