// Every part collects flat triangles into a single mesh per material role.
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from "three";
import type { RacerLook } from "./racer-pixel/look";
import { markHull, type Livery } from "./livery";
import type {
  ProceduralAssetContextV1,
  ProceduralAssetInfoV1,
  ProceduralAssetInstanceV1,
  ProceduralParameterDefinition,
} from "@playdrop/procedural";

export type V = [number, number, number];
export type Section = [z: number, x: number, halfWidth: number, bottom: number, top: number];
export const trim = "#292e37",
  rubber = "#191c22",
  steel = "#919ba6",
  ivory = "#ffefd3",
  leather = "#413c40";
export const paint = "paint",
  glow = "glow";
const vector = (p: V) => new Vector3(...p);
export class Part {
  private colors = new Map<string, Color>();
  private buffers = new Map<string, { pos: number[]; col: number[] }>();
  constructor(
    readonly node: Object3D,
    private glowColor: string,
    private livery?: Livery,
    readonly look: RacerLook = {},
    readonly far = false,
  ) {}
  buffer(role: string) {
    const buffer = this.buffers.get(role) ?? { pos: [], col: [] };
    this.buffers.set(role, buffer);
    return buffer;
  }
  face(points: V[], color: string, surface?: string) {
    const role = surface ?? (color === paint || color === glow ? color : "lit");
    const ink = color === glow ? this.look.glow ?? "#ffffff" : color === paint ? "#ffffff" : color;
    const buffer = this.buffer(role);
    const c = this.colors.get(ink) ?? new Color(ink);
    this.colors.set(ink, c);
    for (let i = 1; i < points.length - 1; i++) {
      buffer.pos.push(...points[0], ...points[i], ...points[i + 1]);
      for (let k = 0; k < 3; k++) buffer.col.push(c.r, c.g, c.b);
    }
  }
  // Bake three concentric regions into the same unlit buffer. All rings share edges.
  hotLens(outline: V[]) {
    const centre = outline.reduce((v, pt) => v.add(vector(pt)), new Vector3()).divideScalar(outline.length);
    const ring = (scale: number) =>
      outline.map(
        (pt) =>
          vector(pt)
            .lerp(centre, 1 - scale)
            .toArray() as V,
      );
    const step = new Color(this.look.glow).lerp(new Color("white"), 0.3);
    if (this.far) {
      // A single bevel interpolates to the pale inner lip at traffic distance.
      const inner = ring(0.4);
      const rgb = new Color(this.look.glow).toArray(),
        lip = step.toArray();
      const buf = this.buffer(glow);
      for (let i = 0; i < outline.length; i++) {
        const k = (i + 1) % outline.length;
        buf.pos.push(...outline[i], ...outline[k], ...inner[k], ...outline[i], ...inner[k], ...inner[i]);
        buf.col.push(...rgb, ...rgb, ...lip, ...rgb, ...lip, ...lip);
      }
      this.face(inner, "#ffffff", glow);
      return;
    }
    const bands = [outline, ring(0.65), ring(0.39)];
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < outline.length; i++) {
        const k = (i + 1) % outline.length;
        this.face(
          [bands[j][i], bands[j][k], bands[j + 1][k], bands[j + 1][i]],
          j === 0 ? glow : "#" + step.getHexString(),
          glow,
        );
      }
    }
    this.face(bands[2], "#ffffff", glow);
  }
  // Counterclockwise rings seen from the positive end. Faces may change finish around a section.
  shell(rings: V[][], finish: (segment: number, side: number) => string, caps = true) {
    if (caps) this.face([...rings[0]].reverse(), finish(0, -1));
    for (let j = 0; j < rings.length - 1; j++) {
      const first = rings[j],
        next = rings[j + 1];
      for (let i = 0; i < first.length; i++) {
        const k = (i + 1) % first.length;
        this.face([first[i], first[k], next[k], next[i]], finish(j, i));
      }
    }
    if (caps) this.face(rings[rings.length - 1], finish(rings.length - 2, -1));
  }
  // A pressed shell with a dark keel and chamfered shoulders. Station coordinates are in metres.
  hull(stations: Section[], color: string, faceted = true, keel = color, marked = false) {
    const rings = stations.map(([z, x, w, b, t]): V[] =>
      faceted
        ? [
            [x - w * 0.78, b, z],
            [x + w * 0.78, b, z],
            [x + w, b + (t - b) * 0.36, z],
            [x + w * 0.94, b + (t - b) * 0.74, z],
            [x + w * 0.68, t, z],
            [x - w * 0.68, t, z],
            [x - w * 0.94, b + (t - b) * 0.74, z],
            [x - w, b + (t - b) * 0.36, z],
          ]
        : [
            [x - w, b, z],
            [x + w, b, z],
            [x + w * 0.83, t, z],
            [x - w * 0.83, t, z],
          ],
    );
    const finish = (side: number) =>
      (side >= 0 && side <= (faceted ? 1 : 0)) || (faceted && side === 7) ? keel : color;
    this.shell(rings, (_, side) => finish(side));
    if (marked && this.livery && this.livery.scheme !== "solid")
      markHull(this, rings, stations, this.livery, (side) => finish(side) === paint);
  }
  box(center: V, size: V, color: string, hotBack = false) {
    const [x, y, z] = center,
      [w, h, d] = size;
    const ring = (depth: number): V[] => [
      [x - w / 2, y - h / 2, depth],
      [x + w / 2, y - h / 2, depth],
      [x + w / 2, y + h / 2, depth],
      [x - w / 2, y + h / 2, depth],
    ];
    const rings = [ring(z - d / 2), ring(z + d / 2)];
    if (this.look.glow && hotBack) {
      this.hotLens([...rings[0]].reverse());
      this.shell(rings, () => color, false);
      this.face(rings[1], color);
    } else this.shell(rings, () => color);
  }
  // Turn a profile about an arbitrary axis; each station is distance, radius, outgoing band colour.
  turn(origin: V, axis: V, profile: [number, number, string][], sides: number, caps = true, hotCap?: "start" | "end") {
    const n = vector(axis).normalize();
    const u = (Math.abs(n.y) < 0.95 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)).cross(n).normalize();
    const v = new Vector3().crossVectors(n, u);
    const rings = profile.map(([distance, radius]) =>
      Array.from(
        { length: sides },
        (_, i) =>
          vector(origin)
            .addScaledVector(n, distance)
            .addScaledVector(u, radius * Math.cos((i * 2 * Math.PI) / sides))
            .addScaledVector(v, radius * Math.sin((i * 2 * Math.PI) / sides))
            .toArray() as V,
      ),
    );
    if (this.look.glow && hotCap) {
      this.shell(rings, (j) => profile[j][2], false);
      const start = [...rings[0]].reverse(),
        end = rings.at(-1)!;
      if (hotCap === "start") {
        this.hotLens(start);
        this.face(end, profile.at(-1)![2]);
      } else {
        this.face(start, profile[0][2]);
        this.hotLens(end);
      }
      return;
    }
    this.shell(rings, (j, side) => (side === -1 && j === rings.length - 2 ? profile.at(-1)![2] : profile[j][2]), caps);
  }
  rod(a: V, b: V, r: number, c: string, sides = 6) {
    const d = vector(b).sub(vector(a));
    this.turn(
      a,
      d.toArray() as V,
      [
        [0, r, c],
        [d.length(), r, c],
      ],
      sides,
    );
  }
  finish() {
    for (const [role, { pos, col }] of this.buffers) {
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(pos, 3));
      // Apply the display ceiling after meshing so highlight boundaries keep their geometry.
      if (role === paint) for (let i = 0; i < col.length; i++) col[i] = Math.min(1, col[i]);
      // Preserve the radiance of the lamps and ceramic tips on this surface.
      const gain = col.reduce((peak, value) => Math.max(peak, value), 1);
      if (gain > 1) {
        for (let i = 0; i < col.length; i++) col[i] /= gain;
        g.userData.colourGain = gain;
      }
      g.setAttribute("color", new Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const material =
        role === glow
          ? new MeshBasicMaterial({ vertexColors: true, color: this.look.glow ? "#ffffff" : this.glowColor })
          : new MeshStandardMaterial({
              vertexColors: true,
              color: role === paint ? this.look.paint ?? "#ffffff" : "#ffffff",
              roughness: role === paint ? 0.42 : 0.74,
              metalness: role === paint ? 0.15 : 0.06,
            });
      material.color.multiplyScalar(gain);
      material.name = role;
      const mesh = new Mesh(g, material);
      mesh.name = role;
      mesh.castShadow = mesh.receiveShadow = role !== glow;
      this.node.add(mesh);
    }
    this.buffers.clear();
  }
}
export class Assembly {
  readonly root = new Group();
  readonly parts: Record<string, Group> = {};
  readonly sockets: Record<string, Object3D> = {};
  readonly fixed: Part;
  private builders: Part[] = [];
  constructor(
    private glowColor: string,
    private livery?: Livery,
    readonly look: RacerLook = {},
    readonly far = false,
  ) {
    this.fixed = this.builder(this.root);
  }
  private builder(node: Object3D) {
    const p = new Part(node, this.glowColor, this.livery, this.look, this.far);
    this.builders.push(p);
    return p;
  }
  part(name: string, pos: V = [0, 0, 0], parent = this.fixed) {
    const node = new Group();
    node.name = name;
    node.position.set(...pos);
    parent.node.add(node);
    this.parts[name] = node;
    return this.builder(node);
  }
  socket(name: string, pos: V, parent = this.fixed) {
    const node = new Object3D();
    node.name = name;
    node.position.set(...pos);
    parent.node.add(node);
    this.sockets[name] = node;
    return node;
  }
  finish() {
    for (const p of this.builders) p.finish();
  }
  dispose() {
    this.root.traverse((n) => {
      if (n instanceof Mesh) {
        n.geometry.dispose();
        n.material.dispose();
      }
    });
    this.root.clear();
  }
}

export function sel(label: string, options: readonly string[]): ProceduralParameterDefinition {
  return {
    type: "select",
    label,
    default: options[0],
    options: [...options],
    affects: "geometry",
    presentation: { icon: "variation", control: "select" },
  };
}
export function num(
  label: string,
  value: number,
  min: number,
  max: number,
  step: number,
): ProceduralParameterDefinition {
  return {
    type: "number",
    label,
    default: value,
    min,
    max,
    step,
    affects: "geometry",
    presentation: { icon: "size", control: "slider" },
  };
}
export const detail = sel("Detail", ["near", "far"]);
export const schemes = {
  scheme: sel("Paint scheme", ["solid", "stripe", "twoTone", "band"]),
  accent: sel("Accent", ["light", "dark"]),
};
type Values = Record<string, string | number>;
export function defineAsset(
  id: string,
  title: string,
  summary: string,
  parameters: Record<string, ProceduralParameterDefinition>,
  build: (a: Assembly, v: Values) => void,
  defaults?: (v: Values) => Values,
) {
  const info: ProceduralAssetInfoV1 = {
    protocol: "playdrop-procedural@1",
    id,
    title,
    summary,
    version: "0.3.0",
    kind: "model",
    tags: ["racing"],
    pack: { id: "racers-kit", title: "PlayDrop Racers Kit", sourceProject: "playdrop-templates/packs/racers-kit" },
    sourceEntry: `src/assets/${id}.ts`,
    distFile: `dist/${id}.mjs`,
    requirements: { renderer: "webgl", three: "0.183.2" },
  };
  const lookKeys = parameters.pattern
    ? (["paint", "secondary", "pattern", "number", "glow", "wheels", "rims", "words"] as const)
    : [];
  function create(context: ProceduralAssetContextV1 = {}): ProceduralAssetInstanceV1 {
    const object = new Group();
    object.name = id;
    const values = Object.fromEntries(
      Object.entries(parameters)
        .filter(([k]) => !lookKeys.some((key) => key === k))
        .map(([k, p]) => [k, p.default]),
    ) as Values;
    const selection = { parts: {} as Record<string, Group>, sockets: {} as Record<string, Object3D> };
    let assembly: Assembly;
    const explicit = new Set<string>();
    function configure(input: Record<string, unknown> = {}) {
      for (const [k, v] of Object.entries(input)) {
        // An explicitly supplied finish replaces the previous override, even if it is invalid.
        if (lookKeys.some(key => key === k)) {
          explicit.delete(k);
          delete values[k];
        }
        const p = parameters[k];
        if (p?.type === "number" && typeof v === "number" && Number.isFinite(v)) {
          explicit.add(k);
          values[k] = Math.max(
            p.min,
            Math.min(p.max, Number((Math.round((v - p.min) / p.step) * p.step + p.min).toFixed(6))),
          );
        }
        const hex = typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
        if ((p?.type === "color" || (p && k === "glow")) && hex) {
          values[k] = v;
          explicit.add(k);
        }
        const choice = k === "number" && typeof v === "number" ? String(v) : v;
        if (p?.type === "select" && typeof choice === "string" && p.options.includes(choice)) {
          values[k] = choice;
          explicit.add(k);
        }
        if (k === "words" && id === "racer-craft" && typeof v === "string") {
          const words = v.trim().toUpperCase().replace(/ +/g, " ");
          if (/^[A-Z ]{0,10}$/.test(words)) {
            values.words = words;
            explicit.add(k);
          }
        }
      }
      for (const [id, value] of Object.entries(defaults?.(values) ?? {})) if (!explicit.has(id)) values[id] = value;
      assembly?.dispose();
      object.clear();
      const look: RacerLook = {};
      if (parameters.paint && !parameters.pattern) look.paint = String(values.paint);
      for (const key of lookKeys) {
        if (explicit.has(key) && !((key === "number" || key === "glow") && values[key] === "none"))
          look[key] = String(values[key]);
      }
      assembly = new Assembly(
        id === "racer-kart" ? "#ffb453" : "#50eeff",
        values.scheme
          ? {
              scheme: look.pattern ? "solid" : String(values.scheme),
              rear: id === "racer-kart" ? -0.32 : -0.62,
              accent: look.secondary ?? (values.accent === "dark" ? "#26292e" : "#f2efe6"),
            }
          : undefined,
        look,
        values.detail === "far",
      );
      build(assembly, values);
      assembly.finish();
      object.add(assembly.root);
      for (const key of ["parts", "sockets"] as const) {
        for (const old of Object.keys(selection[key])) delete selection[key][old];
        Object.assign(selection[key], assembly[key]);
      }
    }
    configure(context.parameters);
    return {
      object,
      capabilities: { controls: { parameters, values: () => ({ ...values }), configure }, selection },
      reset() {},
      update() {},
      dispose() {
        assembly.dispose();
        object.clear();
      },
    };
  }
  return { info, create };
}
