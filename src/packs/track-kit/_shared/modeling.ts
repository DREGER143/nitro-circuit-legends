/**
 * track-kit shared modeling: a coloured triangle builder and the `defineAsset` wrapper every module uses.
 *
 * Rules of the pack (the template kit's pack loader relies on them):
 * - every mesh has `position`, `normal` and `color` (linear) and uses `MeshStandardMaterial({ vertexColors: true })`
 *   (lit) or `MeshBasicMaterial({ vertexColors: true })` (unlit: lamps and glows);
 * - a surface a game recolours at run time is its own mesh with white vertex colours and `material.color` set
 *   (`material.name` is "paint" for body paint, "light" for lamps);
 * - metres, +Y up, front +Z, origin on the ground at the centre. Facing +Z, the asset's left is +X.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Material,
  type Object3D,
} from "three";
import type {
  ProceduralAssetContextV1,
  ProceduralAssetInfoV1,
  ProceduralAssetInstanceV1,
  ProceduralAssetPresentationV1,
  ProceduralParameterDefinition,
  ProceduralParameterIcon,
  ProceduralParameterValues,
} from "@playdrop/procedural";

export type Vec3 = readonly [number, number, number];
export type Style = "lowpoly" | "voxel";

export const PACK = { id: "track-kit", title: "PlayDrop Track Kit", sourceProject: "playdrop-templates/packs/track-kit" } as const;
export const PACK_VERSION = "0.1.0";

const scratch = new Color();

/** Collects flat-shaded coloured triangles. Every primitive winds its faces away from an inside point. */
export class Shape {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];

  /** The number of vertices so far: pass it to `gradeY`, `shadeFrom` or `transformFrom` to treat what follows. */
  mark(): number { return this.positions.length / 3; }

  /**
   * Baked shade: multiplies the colour of every vertex added since `from` by a factor that goes from `f0` at
   * height `y0` to `f1` at `y1` (clamped outside). Walls darker at their foot, bodies darker underneath.
   */
  gradeY(from: number, y0: number, y1: number, f0: number, f1: number): this {
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const t = Math.min(1, Math.max(0, (this.positions[i + 1] - y0) / (y1 - y0 || 1)));
      const f = f0 + (f1 - f0) * t;
      this.colors[i] *= f; this.colors[i + 1] *= f; this.colors[i + 2] *= f;
    }
    return this;
  }

  /** Baked shade by a function of the vertex position: `factor(x, y, z)` multiplies the colour. */
  shadeFrom(from: number, factor: (x: number, y: number, z: number) => number): this {
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const f = factor(this.positions[i], this.positions[i + 1], this.positions[i + 2]);
      this.colors[i] *= f; this.colors[i + 1] *= f; this.colors[i + 2] *= f;
    }
    return this;
  }

  /** Moves every vertex added since `from` (and turns its normal): `yaw` about Y, then the offset. */
  transformFrom(from: number, dx: number, dy: number, dz: number, yaw = 0): this {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const x = this.positions[i], z = this.positions[i + 2];
      this.positions[i] = x * c + z * s + dx; this.positions[i + 1] += dy; this.positions[i + 2] = -x * s + z * c + dz;
      const nx = this.normals[i], nz = this.normals[i + 2];
      this.normals[i] = nx * c + nz * s; this.normals[i + 2] = -nx * s + nz * c;
    }
    return this;
  }

  /**
   * A box with every edge bevelled by `bevel`: the form that catches light. Vertical edges and the top rim are
   * chamfered; with `open` the bottom face and bottom chamfer are left out (it sits on something).
   */
  bevelBox(cx: number, cy: number, cz: number, w: number, h: number, d: number, bevel: number, color: string, open = false): this {
    const b = Math.max(0, Math.min(bevel, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
    if (b <= 1e-4) return this.box(cx, cy, cz, w, h, d, color, open);
    const inside: Vec3 = [cx, cy, cz];
    const ring = (inset: number, y: number): Vec3[] => {
      const x = w / 2 - inset, z = d / 2 - inset, k = b; // octagon: the corner is cut by k
      return [[-x + k, y, -z], [x - k, y, -z], [x, y, -z + k], [x, y, z - k], [x - k, y, z], [-x + k, y, z], [-x, y, z - k], [-x, y, -z + k]]
        .map(p => [cx + p[0], cy + p[1], cz + p[2]] as Vec3);
    };
    const rings: Vec3[][] = open
      ? [ring(0, -h / 2), ring(0, h / 2 - b), ring(b, h / 2)]
      : [ring(b, -h / 2), ring(0, -h / 2 + b), ring(0, h / 2 - b), ring(b, h / 2)];
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      this.quad(rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i], inside, color);
    }
    const top = rings[rings.length - 1];
    for (let i = 1; i < 7; i++) this.tri(top[0], top[i], top[i + 1], inside, color);
    if (!open) { const bottom = rings[0]; for (let i = 1; i < 7; i++) this.tri(bottom[0], bottom[i], bottom[i + 1], inside, color); }
    return this;
  }

  get triangles(): number { return this.positions.length / 9; }
  get empty(): boolean { return this.positions.length === 0; }

  /** One triangle whose normal points away from `inside`. */
  tri(a: Vec3, b: Vec3, c: Vec3, inside: Vec3, color: string): this {
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    let vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return this;
    nx /= length; ny /= length; nz /= length;
    let second = b, third = c;
    if (nx * (a[0] - inside[0]) + ny * (a[1] - inside[1]) + nz * (a[2] - inside[2]) < 0) {
      second = c; third = b; nx = -nx; ny = -ny; nz = -nz;
      ux = vx; uy = vy; uz = vz;
    }
    scratch.set(color);
    for (const point of [a, second, third]) {
      this.positions.push(point[0], point[1], point[2]);
      this.normals.push(nx, ny, nz);
      this.colors.push(scratch.r, scratch.g, scratch.b);
    }
    return this;
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, inside: Vec3, color: string): this {
    return this.tri(a, b, c, inside, color).tri(a, c, d, inside, color);
  }

  /** Axis-aligned box centred at (cx, cy, cz). `open` leaves the bottom face out (it sits on something). */
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, color: string, open = false): this {
    return this.taper(cx, cz, w, d, cy - h / 2, cx, cz, w, d, cy + h / 2, color, open);
  }

  /** A box whose top rectangle differs from its bottom rectangle: wedges, chamfers, pitched and tapered forms. */
  taper(bx: number, bz: number, bw: number, bd: number, y0: number, tx: number, tz: number, tw: number, td: number, y1: number, color: string, open = false): this {
    const inside: Vec3 = [(bx + tx) / 2, (y0 + y1) / 2, (bz + tz) / 2];
    const b: Vec3[] = [[bx - bw / 2, y0, bz - bd / 2], [bx + bw / 2, y0, bz - bd / 2], [bx + bw / 2, y0, bz + bd / 2], [bx - bw / 2, y0, bz + bd / 2]];
    const t: Vec3[] = [[tx - tw / 2, y1, tz - td / 2], [tx + tw / 2, y1, tz - td / 2], [tx + tw / 2, y1, tz + td / 2], [tx - tw / 2, y1, tz + td / 2]];
    for (let i = 0; i < 4; i++) this.quad(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], inside, color);
    this.quad(t[0], t[1], t[2], t[3], inside, color);
    if (!open) this.quad(b[0], b[1], b[2], b[3], inside, color);
    return this;
  }

  /** An axis-aligned panel just outside a wall: centre, outward axis (+x, -x, +y, -y, +z, -z), width and height. */
  panel(cx: number, cy: number, cz: number, facing: "+x" | "-x" | "+y" | "-y" | "+z" | "-z", w: number, h: number, color: string): this {
    const sign = facing[0] === "+" ? 1 : -1;
    const axis = facing[1];
    const inside: Vec3 = axis === "x" ? [cx - sign, cy, cz] : axis === "y" ? [cx, cy - sign, cz] : [cx, cy, cz - sign];
    const p = (u: number, v: number): Vec3 => axis === "x" ? [cx, cy + v, cz + u] : axis === "y" ? [cx + u, cy, cz + v] : [cx + u, cy + v, cz];
    return this.quad(p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2), inside, color);
  }

  /** A round or square bar from `a` to `b` with radius `ra` at a and `rb` at b. `segments` 4 gives a square bar. */
  tube(a: Vec3, b: Vec3, ra: number, rb: number, segments: number, color: string, caps = true): this {
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
    const length = Math.hypot(ax, ay, az);
    if (length < 1e-6) return this;
    const dx = ax / length, dy = ay / length, dz = az / length;
    // a vector not parallel to the axis
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(dy) > 0.9) { ux = 1; uy = 0; }
    let vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
    const vl = Math.hypot(vx, vy, vz);
    vx /= vl; vy /= vl; vz /= vl;
    ux = vy * dz - vz * dy; uy = vz * dx - vx * dz; uz = vx * dy - vy * dx;
    const inside: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const offset = segments === 4 ? Math.PI / 4 : 0;
    const ring = (centre: Vec3, radius: number): Vec3[] => Array.from({ length: segments }, (_, i) => {
      const angle = offset + (i / segments) * Math.PI * 2;
      const c = Math.cos(angle) * radius, s = Math.sin(angle) * radius;
      return [centre[0] + ux * c + vx * s, centre[1] + uy * c + vy * s, centre[2] + uz * c + vz * s] as Vec3;
    });
    const lower = ring(a, ra), upper = ring(b, rb);
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      if (rb > 1e-6) this.quad(lower[i], lower[j], upper[j], upper[i], inside, color);
      else this.tri(lower[i], lower[j], b, inside, color);
    }
    if (caps) for (let i = 1; i < segments - 1; i++) {
      if (ra > 1e-6) this.tri(lower[0], lower[i], lower[i + 1], inside, color);
      if (rb > 1e-6) this.tri(upper[0], upper[i], upper[i + 1], inside, color);
    }
    return this;
  }

  /** A square bar between two points. */
  beam(a: Vec3, b: Vec3, thickness: number, color: string): this {
    return this.tube(a, b, thickness * Math.SQRT1_2, thickness * Math.SQRT1_2, 4, color);
  }

  /**
   * A side silhouette swept across X: `profile` lists (z, y, halfWidth) around a convex outline. Car bodies, roofs,
   * awnings. Faces between consecutive points, and one cap on each side.
   */
  loft(profile: ReadonlyArray<readonly [number, number, number]>, color: string, cx = 0): this {
    const count = profile.length;
    let mz = 0, my = 0;
    for (const point of profile) { mz += point[0]; my += point[1]; }
    const inside: Vec3 = [cx, my / count, mz / count];
    for (let i = 0; i < count; i++) {
      const p = profile[i], q = profile[(i + 1) % count];
      this.quad([cx - p[2], p[1], p[0]], [cx + p[2], p[1], p[0]], [cx + q[2], q[1], q[0]], [cx - q[2], q[1], q[0]], inside, color);
    }
    for (const side of [-1, 1]) for (let i = 1; i < count - 1; i++) {
      const a = profile[0], b = profile[i], c = profile[i + 1];
      this.tri([cx + side * a[2], a[1], a[0]], [cx + side * b[2], b[1], b[0]], [cx + side * c[2], c[1], c[0]], inside, color);
    }
    return this;
  }

  /** A faceted ball: tree crowns, bushes, knobs. 24 triangles. */
  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: string, turn = 0): this {
    const inside: Vec3 = [cx, cy, cz];
    const sides = 6;
    const ring = (height: number, scale: number): Vec3[] => Array.from({ length: sides }, (_, i) => {
      const angle = turn + (i / sides) * Math.PI * 2;
      return [cx + Math.cos(angle) * rx * scale, cy + height * ry, cz + Math.sin(angle) * rz * scale] as Vec3;
    });
    const upper = ring(0.42, 0.82), lower = ring(-0.42, 0.82);
    const top: Vec3 = [cx, cy + ry, cz], bottom: Vec3 = [cx, cy - ry, cz];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.tri(upper[i], upper[j], top, inside, color);
      this.quad(lower[i], lower[j], upper[j], upper[i], inside, color);
      this.tri(lower[i], lower[j], bottom, inside, color);
    }
    return this;
  }

  /** An outline in the XY plane (convex or star-shaped around its centre) given thickness along Z. */
  slab(outline: ReadonlyArray<readonly [number, number]>, z0: number, z1: number, color: string, cx = 0, cy = 0): this {
    const inside: Vec3 = [cx, cy, (z0 + z1) / 2];
    const count = outline.length;
    for (let i = 0; i < count; i++) {
      const p = outline[i], q = outline[(i + 1) % count];
      this.quad([cx + p[0], cy + p[1], z0], [cx + q[0], cy + q[1], z0], [cx + q[0], cy + q[1], z1], [cx + p[0], cy + p[1], z1], inside, color);
      this.tri([cx, cy, z0], [cx + p[0], cy + p[1], z0], [cx + q[0], cy + q[1], z0], inside, color);
      this.tri([cx, cy, z1], [cx + p[0], cy + p[1], z1], [cx + q[0], cy + q[1], z1], inside, color);
    }
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(this.colors), 3));
    return geometry;
  }
}

/** Concatenates coloured geometries (position, normal, color; indexed or not) into one non-indexed geometry. */
export function mergeColored(parts: readonly BufferGeometry[]): BufferGeometry {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [];
  for (const part of parts) {
    const source = part.index ? part.toNonIndexed() : part;
    const position = source.attributes.position, normal = source.attributes.normal, color = source.attributes.color;
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal ? normal.getX(i) : 0, normal ? normal.getY(i) : 1, normal ? normal.getZ(i) : 0);
      colors.push(color ? color.getX(i) : 1, color ? color.getY(i) : 1, color ? color.getZ(i) : 1);
    }
    if (source !== part) source.dispose();
  }
  const merged = new BufferGeometry();
  merged.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  merged.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  merged.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
  return merged;
}

/** Deterministic 0..1 values from a seed. */
export function random(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) + 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Darker (< 1) or lighter (> 1) version of a #rrggbb colour. */
export function shade(color: string, factor: number): string {
  const n = Number.parseInt(color.slice(1), 16);
  return `#${[16, 8, 0].map(shift => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * factor))).toString(16).padStart(2, "0")).join("")}`;
}

export const snap = (value: number, grid: number): number => Math.max(grid, Math.round(value / grid) * grid);

/** The object tree of one built asset: named parts, sockets and the materials it owns. */
export class Assembly {
  readonly root = new Group();
  readonly parts: Record<string, Object3D> = {};
  readonly sockets: Record<string, Object3D> = {};
  private readonly owned: Array<{ dispose(): void }> = [];
  private litMaterial: MeshStandardMaterial | null = null;
  private unlitMaterial: MeshBasicMaterial | null = null;

  constructor(private readonly roughness: number, private readonly metalness: number) {}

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
      this.litMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: this.roughness, metalness: this.metalness });
      this.owned.push(this.litMaterial);
    }
    return this.add(parent, shape, this.litMaterial, "lit");
  }

  /** Fixed-colour unlit surfaces: lamps, glows. */
  unlit(parent: Object3D, shape: Shape): Mesh | null {
    if (!this.unlitMaterial) {
      this.unlitMaterial = new MeshBasicMaterial({ vertexColors: true });
      this.owned.push(this.unlitMaterial);
    }
    const mesh = this.add(parent, shape, this.unlitMaterial, "unlit");
    if (mesh) { mesh.castShadow = false; mesh.receiveShadow = false; }
    return mesh;
  }

  /** A lit surface a game recolours: build `shape` in white ("#ffffff"); the colour lives on the material. */
  paint(parent: Object3D, shape: Shape, color: string, roughness = 0.42, metalness = 0.25): Mesh | null {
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
    if (mesh) { mesh.castShadow = false; mesh.receiveShadow = false; }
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
  }
}

// ---- parameter helpers ---------------------------------------------------------------------------------------

export const WHITE = "#ffffff";

export function num(label: string, value: number, min: number, max: number, step: number, icon: ProceduralParameterIcon = "size", unit?: string): ProceduralParameterDefinition {
  return { type: "number", label, default: value, min, max, step, affects: "geometry", presentation: { icon, control: "slider", ...(unit ? { unit } : {}) } };
}

export function col(label: string, value: string): ProceduralParameterDefinition {
  return { type: "color", label, default: value, affects: "material", presentation: { icon: "color", control: "color" } };
}

export function sel(label: string, value: string, options: readonly string[], icon: ProceduralParameterIcon = "variation"): ProceduralParameterDefinition {
  return { type: "select", label, default: value, options: [...options], affects: "geometry", presentation: { icon, control: options.length <= 3 ? "segmented" : "select" } };
}

export function flag(label: string, value: boolean): ProceduralParameterDefinition {
  return { type: "boolean", label, default: value, affects: "geometry", presentation: { icon: "toggle", control: "toggle" } };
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
  build(assembly: Assembly, values: Values): void;
  /** Optional idle motion (a pickup that spins). */
  update?(root: Object3D, elapsed: number): void;
}

function accept(definition: ProceduralParameterDefinition, value: unknown): number | string | boolean | undefined {
  if (definition.type === "number") return typeof value === "number" && Number.isFinite(value) ? Math.min(definition.max, Math.max(definition.min, value)) : undefined;
  if (definition.type === "boolean") return typeof value === "boolean" ? value : undefined;
  if (definition.type === "color") return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
  if (definition.type === "select") return typeof value === "string" && definition.options.some(option => (typeof option === "string" ? option : option.value) === value) ? value : undefined;
  return undefined;
}

/** Turns a spec into a `playdrop-procedural@1` module: `info` and `create(context)`. */
export function defineAsset(spec: AssetSpec): { info: ProceduralAssetInfoV1; create(context?: ProceduralAssetContextV1): ProceduralAssetInstanceV1 } {
  const info: ProceduralAssetInfoV1 = {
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
    presentation: spec.presentation ?? { scene: "outdoor", camera: { azimuth: 35, elevation: 22, padding: 1.15 } },
  };
  return {
    info,
    create(context: ProceduralAssetContextV1 = {}): ProceduralAssetInstanceV1 {
      const values: Values = {};
      for (const [id, definition] of Object.entries(spec.parameters)) values[id] = definition.default as number | string | boolean;
      const apply = (incoming: Partial<ProceduralParameterValues> | undefined): void => {
        for (const [id, value] of Object.entries(incoming ?? {})) {
          const definition = spec.parameters[id];
          if (!definition) continue;
          const accepted = accept(definition, value);
          if (accepted !== undefined) values[id] = accepted;
        }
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
        spec.build(assembly, values);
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
            configure(next) { apply(next); rebuild(); },
          },
          selection: { parts, sockets },
        },
        reset() { elapsed = 0; if (assembly) spec.update?.(assembly.root, 0); },
        update(delta: number) { elapsed += delta; if (assembly) spec.update?.(assembly.root, elapsed); },
        dispose() { assembly?.dispose(); assembly = null; object.clear(); },
      };
    },
  };
}

export const str = (values: Values, id: string): string => String(values[id]);
export const val = (values: Values, id: string): number => Number(values[id]);
export const on = (values: Values, id: string): boolean => values[id] === true;
export const styleOf = (values: Values): Style => (values.style === "voxel" ? "voxel" : "lowpoly");
export type { Values };
