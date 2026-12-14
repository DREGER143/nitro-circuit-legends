// The subject models share the Sky Kit flat-facet assembler with the inherited aircraft.
import { Color, Group } from "three";
import { eachTextTexel, textWidth } from "../heritage/vehicles/_shared/pixel/livery-font";
import { Assembly, Shape, type Vec3 } from "../geometry/modeling";

export { Shape };
export type { Vec3 };
export const ink = "#253641",
  rubber = "#313c40",
  iron = "#50616a",
  alloy = "#9bafad";
export const ivory = "#f2e8cc",
  brass = "#dfa94d",
  glass = "#315f70",
  glassLight = "#548598";
export const sides = [-1, 1] as const;
export type Station = [z: number, halfWidth: number, bottom: number, top: number, x?: number];
type Finish = string | ((segment: number, face: number) => string | null);

// Longitudinal plating. The shoulder and lower chine are separate continuous surfaces.
export function shell(s: Shape, stations: Station[], paint: Finish, chine = 0.23, shoulder = 0.17) {
  const sections = stations.map(([z, w, lo, hi, x = 0]) => {
    const h = hi - lo;
    return [
      [-0.72 * w, lo],
      [0.72 * w, lo],
      [w, lo + h * chine],
      [w, hi - h * shoulder],
      [0.78 * w, hi],
      [-0.78 * w, hi],
      [-w, hi - h * shoulder],
      [-w, lo + h * chine],
    ].map(([u, v]) => [x + u, v, z] as Vec3);
  });
  const tint = (i: number, k: number) => (typeof paint === "string" ? paint : paint(i, k));
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i],
      b = sections[i + 1];
    const inside: Vec3 = [
      (a[2][0] + a[6][0] + b[2][0] + b[6][0]) / 4,
      (a[0][1] + a[4][1] + b[0][1] + b[4][1]) / 4,
      (a[0][2] + b[0][2]) / 2,
    ];
    for (let k = 0; k < 8; k++) {
      const color = tint(i, k);
      if (color) s.quad(a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k], inside, color);
    }
    for (const [end, cap] of [
      [i === 0, a],
      [i === sections.length - 2, b],
    ] as const) {
      if (end) for (let j = 1; j < 7; j++) s.tri(cap[0], cap[j], cap[j + 1], inside, tint(i, 8) ?? ink);
    }
  }
}

// A window is a real inset in the frame's colour field. Bilinear coordinates keep it on sloping faces.
function pane(s: Shape, corners: Vec3[], inside: Vec3, frame: string, windows: number) {
  const at = (u: number, v: number): Vec3 => {
    const channel = (k: number) =>
      ((1 - u) * corners[0][k] + u * corners[1][k]) * (1 - v) +
      ((1 - u) * corners[3][k] + u * corners[2][k]) * v;
    return [channel(0), channel(1), channel(2)];
  };
  const tile = (u: number, v: number, x: number, y: number, c: string) =>
    s.quad(at(u, v), at(x, v), at(x, y), at(u, y), inside, c);
  tile(0, 0, 1, 0.095, frame);
  tile(0, 0.905, 1, 1, frame);
  for (let i = 0; i < windows; i++) {
    const a = i / windows,
      b = (i + 1) / windows,
      inset = 0.034 / windows;
    tile(a, 0.095, a + inset, 0.905, frame);
    tile(b - inset, 0.095, b, 0.905, frame);
    tile(a + inset, 0.095, b - inset, 0.27, glass);
    const lo = a + inset,
      hi = b - inset,
      glint = (hi - lo) * 0.095;
    s.quad(at(lo, 0.27), at(lo + glint, 0.27), at(lo + glint * 2.5, 0.905), at(lo, 0.905), inside, "#588291");
    s.quad(
      at(lo + glint, 0.27),
      at(hi, 0.27),
      at(hi, 0.905),
      at(lo + glint * 2.5, 0.905),
      inside,
      i % 3 === 0 ? glassLight : "#477787",
    );
  }
}

export interface Cabin {
  x?: number;
  z: number;
  w: number;
  d: number;
  sill: number;
  roof: number;
  topWidth?: number;
  topDepth?: number;
  rake?: number;
  sidePanes: number;
  frontPanes?: number;
  frame: string;
  cap: string;
}
export function cabin(s: Shape, c: Cabin) {
  const { x = 0, z, w, d, sill, roof, topWidth = w * 0.9, topDepth = d * 0.89, rake = 0 } = c;
  const ring = (width: number, depth: number, y: number, offset: number): Vec3[] =>
    [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ].map(([u, v]) => [x + (u * width) / 2, y, z + offset + (v * depth) / 2]);
  const a = ring(w, d, sill, 0),
    b = ring(topWidth, topDepth, roof, rake);
  const inside: Vec3 = [x, (sill + roof) / 2, z];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pane(s, [a[i], a[j], b[j], b[i]], inside, c.frame, i % 2 ? c.sidePanes : (c.frontPanes ?? 2));
  }
  s.bevelBox(x, roof + 0.055, z + rake, topWidth + 0.16, 0.15, topDepth + 0.17, 0.045, c.cap);
}

export function rail(s: Shape, points: Vec3[], height: number, color = alloy, r = 0.047) {
  for (const [i, p] of points.entries()) {
    const top: Vec3 = [p[0], p[1] + height, p[2]];
    s.tube(p, top, r, r, 4, color);
    if (i)
      for (const h of [0.48, 1]) {
        const a = points[i - 1];
        s.tube([a[0], a[1] + height * h, a[2]], [p[0], p[1] + height * h, p[2]], r, r, 4, color);
      }
  }
}
export function vent(s: Shape, x: number, y: number, z: number, d: number, h: number, side: number, rows = 4) {
  s.box(x, y, z, 0.035, h, d, ink);
  for (let i = 0; i < rows; i++)
    s.box(x + 0.024 * side, y + h * ((i + 0.55) / rows - 0.5), z, 0.045, h / (rows * 2.4), d * 0.9, iron);
}
export function lamp(s: Shape, x: number, y: number, z: number, r: number, back = 1) {
  s.tube([x, y, z], [x, y, z + back * 0.085], r * 1.22, r * 1.18, 8, ink);
  s.tube([x, y, z + back * 0.085], [x, y, z + back * 0.11], r, r * 0.91, 8, "#fff3bd");
}
export function discX(s: Shape, x: number, y: number, z: number, r: number, depth: number, color: string) {
  s.tube([x - depth / 2, y, z], [x + depth / 2, y, z], r, r, 8, color);
}
export function wheel(s: Shape, r: number, w: number, metal = alloy) {
  discX(s, 0, 0, 0, r, w, rubber);
  for (const n of sides) {
    discX(s, n * w * 0.5, 0, 0, r * 0.72, w * 0.08, ink);
    discX(s, n * w * 0.555, 0, 0, r * 0.56, w * 0.05, metal);
    discX(s, n * w * 0.6, 0, 0, r * 0.19, w * 0.075, iron);
  }
}
export function tone(v: unknown, fallback: string) {
  return typeof v === "string" && /^#[\da-f]{6}$/i.test(v) ? v : fallback;
}
export function darken(color: string, amount = 0.7) {
  return "#" + new Color(color).multiplyScalar(amount).getHexString();
}

export class Workshop {
  readonly assembly = new Assembly(0.76, 0.085);
  readonly fixed = new Shape();
  readonly spin: { node: Group; axis: "x" | "y" | "z"; speed: number }[] = [];
  readonly slides: { node: Group; distance: number; closed: number }[] = [];
  readonly hinges: { node: Group; angle: number }[] = [];
  readonly rolling: Group[] = [];
  readonly linkages: ((wheelAngle: number) => void)[] = [];
  steeringWheel?: Group;
  readonly steering: Group[] = [];
  constructor(
    readonly paint: string,
    readonly trim: string,
  ) {}
  part(name: string, at: Vec3, draw: (s: Shape) => void, parent = this.assembly.root) {
    const node = this.assembly.part(name, parent, ...at);
    const s = new Shape();
    draw(s);
    this.assembly.lit(node, s);
    return node;
  }
  axle(name: string, at: Vec3, r: number, w: number, steers = false) {
    const pivot = this.assembly.part(name, this.assembly.root, ...at);
    if (steers) this.steering.push(pivot);
    this.rolling.push(this.part(name + "Tyre", [0, 0, 0], (s) => wheel(s, r, w), pivot));
  }
  sliding(name: string, at: Vec3, distance: number, draw: (s: Shape) => void) {
    this.slides.push({ node: this.part(name, at, draw), distance, closed: at[2] });
  }
  seat(at: Vec3, entry: Vec3) {
    this.assembly.socket("seat0", ...at);
    this.assembly.socket("entry0", ...entry);
  }
  finish(id: string) {
    const a = this.assembly;
    a.lit(a.root, this.fixed);
    a.root.name = id;
    const setPhase = (phase: number) => {
      for (const { node, axis, speed } of this.spin) node.rotation[axis] = phase * speed;
    };
    const setDoor = (name: string, v: number) => {
      for (const h of this.hinges) if (h.node.name === name) h.node.rotation.y = h.angle * Math.min(1, Math.max(0, v));
      for (const d of this.slides)
        if (d.node.name === name) d.node.position.z = d.closed + d.distance * Math.min(1, Math.max(0, v));
    };
    const setWheels = (angle: number, steer = 0) => {
      for (const node of this.rolling) node.rotation.x = angle;
      for (const node of this.steering) node.rotation.y = steer;
      if (this.steeringWheel) this.steeringWheel.rotation.z = -2.6 * steer;
      for (const follow of this.linkages) follow(angle);
    };
    let elapsed = 0;
    return {
      object: a.root,
      parts: a.parts,
      sockets: a.sockets,
      capabilities: { selection: { parts: a.parts, sockets: a.sockets } },
      ...(this.slides.length || this.hinges.length ? { setDoor } : {}),
      ...(this.spin.length
        ? {
            setPhase,
            update: (dt: number) => {
              elapsed += dt;
              setPhase(elapsed * 6);
            },
            reset: () => {
              elapsed = 0;
              setPhase(0);
            },
          }
        : {}),
      ...(this.rolling.length || this.steering.length ? { setWheels } : {}),
      dispose: () => {
        a.root.removeFromParent();
        a.dispose();
      },
    };
  }
}

// Chord changes along the span; the pale warning tip is its own section, not a floating stripe.
export function rotor(
  w: Workshop,
  name: string,
  at: Vec3,
  r: number,
  blades: number,
  axis: "y" | "x" | "z",
  speed: number,
) {
  const mount = w.assembly.part(name, w.assembly.root, ...at);
  const orient = new Group();
  mount.add(orient);
  if (axis === "x") orient.rotation.z = -Math.PI / 2;
  if (axis === "z") orient.rotation.x = Math.PI / 2;
  const blade = new Shape();
  blade.tube([0, -0.1, 0], [0, 0.1, 0], r * 0.073, r * 0.055, 10, iron);
  for (let i = 0; i < blades; i++) {
    const mark = blade.mark();
    shell(
      blade,
      [
        [r * 0.045, r * 0.035, 0, 0.065],
        [r * 0.19, r * 0.049, 0, 0.074],
        [r * 0.78, r * 0.04, 0.025, 0.08, -r * 0.025],
        [r * 0.86, r * 0.035, 0.035, 0.085, -r * 0.036],
        [r, 0.024 * r, 0.03, 0.055, -r * 0.06],
      ],
      (j) => (j === 2 ? brass : j === 3 ? ivory : ink),
    );
    blade.transformFrom(mark, 0, 0, 0, (i * Math.PI * 2) / blades + 0.32);
  }
  w.assembly.lit(orient, blade);
  w.spin.push({ node: mount, axis, speed });
  return mount;
}

// A real open torus. Used for fenders, life rings and ducted fan housings.
export function ring(
  s: Shape,
  at: Vec3,
  r: number,
  section: number,
  axis: "x" | "z" | "y",
  paint: string,
  band?: string,
  depth = section,
  n = 16,
) {
  const m = 6;
  const point = (i: number, j: number): Vec3 => {
    const a = (i * Math.PI * 2) / n,
      b = (j * Math.PI * 2) / m,
      rad = r + section * Math.cos(b);
    const u = rad * Math.cos(a),
      v = rad * Math.sin(a),
      t = depth * Math.sin(b);
    const xyz = axis === "z" ? [u, v, t] : axis === "x" ? [t, v, u] : [u, t, v];
    return [at[0] + xyz[0], at[1] + xyz[1], at[2] + xyz[2]];
  };
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * Math.PI * 2) / n;
    const core: Vec3 =
      axis === "z"
        ? [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a), at[2]]
        : axis === "x"
          ? [at[0], at[1] + r * Math.sin(a), at[2] + r * Math.cos(a)]
          : [at[0] + r * Math.cos(a), at[1], at[2] + r * Math.sin(a)];
    for (let j = 0; j < m; j++)
      s.quad(
        point(i, j),
        point(i + 1, j),
        point(i + 1, j + 1),
        point(i, j + 1),
        core,
        band && i % 4 === 0 ? band : paint,
      );
  }
}

// Factory stencils are cut in the existing fleet alphabet. No font file or texture lookup.
export function stencil(
  s: Shape,
  words: string,
  at: Vec3,
  face: "+x" | "-x" | "+z" | "-z",
  pitch: number,
  color: string,
) {
  const horizontal = textWidth(words, true) / 2 - 0.5,
    sign = face[0] === "+" ? 1 : -1;
  eachTextTexel(words, (u, v) => {
    const t = (u - horizontal) * pitch * sign;
    s.panel(
      at[0] + (face[1] === "z" ? t : 0),
      at[1] + (v - 2) * pitch,
      at[2] - (face[1] === "x" ? t : 0),
      face,
      pitch * 1.002,
      pitch * 1.002,
      color,
    );
  }, true);
}
