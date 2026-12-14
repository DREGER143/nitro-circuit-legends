/**
 * track-kit forms: round and organic shapes for creatures, plants and carved stone, on top of `Shape`.
 * Turned posts with smooth radial normals, bent pipes, faceted foliage clumps with baked shade.
 */
import { Color } from "three";
import type { Shape, Vec3 } from "./modeling";

const scratch = new Color();
const scratchB = new Color();

/** A colour between `a` and `b` (#rrggbb), `t` from 0 to 1. */
export function mix(a: string, b: string, t: number): string {
  scratch.set(a); scratchB.set(b);
  scratch.lerp(scratchB, Math.min(1, Math.max(0, t)));
  return `#${scratch.getHexString()}`;
}

type N3 = readonly [number, number, number];

/** One triangle with its own normals and colours per corner, wound to agree with those normals. */
export function tri3(shape: Shape, a: Vec3, b: Vec3, c: Vec3, na: N3, nb: N3, nc: N3, ca: string, cb: string, cc: string): void {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
  if (gx * gx + gy * gy + gz * gz < 1e-16) return;
  const flip = gx * (na[0] + nb[0] + nc[0]) + gy * (na[1] + nb[1] + nc[1]) + gz * (na[2] + nb[2] + nc[2]) < 0;
  const order: Array<[Vec3, N3, string]> = flip ? [[a, na, ca], [c, nc, cc], [b, nb, cb]] : [[a, na, ca], [b, nb, cb], [c, nc, cc]];
  for (const [p, n, color] of order) {
    scratch.set(color);
    shape.positions.push(p[0], p[1], p[2]);
    shape.normals.push(n[0], n[1], n[2]);
    shape.colors.push(scratch.r, scratch.g, scratch.b);
  }
}

/** A flat triangle (one normal, away from `inside`) with a colour per corner: baked gradients on facets. */
export function triFlat(shape: Shape, a: Vec3, b: Vec3, c: Vec3, inside: Vec3, ca: string, cb: string, cc: string): void {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz);
  if (length < 1e-9) return;
  nx /= length; ny /= length; nz /= length;
  if (nx * (a[0] - inside[0]) + ny * (a[1] - inside[1]) + nz * (a[2] - inside[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const n: N3 = [nx, ny, nz];
  tri3(shape, a, b, c, n, n, n, ca, cb, cc);
}

/**
 * A turned form about a vertical axis at (cx, cz): `rings` lists (y, radius, colour?) from the foot up. Normals
 * are round about the axis and flat along each band, so collars and flanges stay crisp. `smooth` false gives facets.
 */
export function lathe(shape: Shape, cx: number, cz: number, rings: ReadonlyArray<readonly [number, number, string?]>, segments: number, color: string, capTop = true, smooth = true, turn = 0): void {
  const angle = (i: number): number => turn + (i / segments) * Math.PI * 2;
  for (let r = 0; r < rings.length - 1; r++) {
    const [y0, r0, c0] = rings[r], [y1, r1, c1] = rings[r + 1];
    const dy = y1 - y0, dr = r1 - r0, length = Math.hypot(dy, dr);
    if (length < 1e-6) continue;
    const nr = dy / length, ny = -dr / length;
    const colorA = c0 ?? color, colorB = c1 ?? color;
    for (let i = 0; i < segments; i++) {
      const a0 = angle(i), a1 = angle(i + 1), am = (a0 + a1) / 2;
      const p = (a: number, radius: number, y: number): Vec3 => [cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius];
      const n = (a: number): N3 => [Math.cos(smooth ? a : am) * nr, ny, Math.sin(smooth ? a : am) * nr];
      const q0 = p(a0, r0, y0), q1 = p(a1, r0, y0), q2 = p(a1, r1, y1), q3 = p(a0, r1, y1);
      if (r0 > 1e-5) tri3(shape, q0, q1, q2, n(a0), n(a1), n(a1), colorA, colorA, colorB);
      if (r1 > 1e-5) tri3(shape, q0, q2, q3, n(a0), n(a1), n(a0), colorA, colorB, colorB);
    }
  }
  const last = rings[rings.length - 1];
  if (capTop && last[1] > 1e-5) {
    const up: N3 = [0, 1, 0], c = last[2] ?? color;
    for (let i = 1; i < segments - 1; i++) {
      tri3(shape, [cx + Math.cos(angle(0)) * last[1], last[0], cz + Math.sin(angle(0)) * last[1]], [cx + Math.cos(angle(i)) * last[1], last[0], cz + Math.sin(angle(i)) * last[1]], [cx + Math.cos(angle(i + 1)) * last[1], last[0], cz + Math.sin(angle(i + 1)) * last[1]], up, up, up, c, c, c);
    }
  }
}

/** A round pipe along a bent path with smooth normals. `radii` and `colors` are one value or one per point. */
export function pipe(shape: Shape, points: ReadonlyArray<Vec3>, radii: number | readonly number[], segments: number, colors: string | readonly string[], capEnd = true): void {
  const count = points.length;
  if (count < 2) return;
  const radius = (i: number): number => typeof radii === "number" ? radii : radii[Math.min(i, radii.length - 1)];
  const colorAt = (i: number): string => typeof colors === "string" ? colors : colors[Math.min(i, colors.length - 1)];
  // a frame carried along the path
  let ux = 1, uy = 0, uz = 0;
  const ringsP: Vec3[][] = [], ringsN: N3[][] = [];
  for (let i = 0; i < count; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(count - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    if (i === 0 && Math.abs(tx) > 0.9) { ux = 0; uy = 0; uz = 1; }
    // remove the tangent part of u, then v = t x u
    const d = ux * tx + uy * ty + uz * tz;
    ux -= d * tx; uy -= d * ty; uz -= d * tz;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
    const ringP: Vec3[] = [], ringN: N3[] = [];
    for (let s = 0; s < segments; s++) {
      const angle = (s / segments) * Math.PI * 2, c = Math.cos(angle), sn = Math.sin(angle);
      const nx = ux * c + vx * sn, ny = uy * c + vy * sn, nz = uz * c + vz * sn;
      ringN.push([nx, ny, nz]);
      ringP.push([points[i][0] + nx * radius(i), points[i][1] + ny * radius(i), points[i][2] + nz * radius(i)]);
    }
    ringsP.push(ringP); ringsN.push(ringN);
  }
  for (let i = 0; i < count - 1; i++) for (let s = 0; s < segments; s++) {
    const t = (s + 1) % segments;
    tri3(shape, ringsP[i][s], ringsP[i][t], ringsP[i + 1][t], ringsN[i][s], ringsN[i][t], ringsN[i + 1][t], colorAt(i), colorAt(i), colorAt(i + 1));
    tri3(shape, ringsP[i][s], ringsP[i + 1][t], ringsP[i + 1][s], ringsN[i][s], ringsN[i + 1][t], ringsN[i + 1][s], colorAt(i), colorAt(i + 1), colorAt(i + 1));
  }
  if (capEnd && radius(count - 1) > 1e-5) {
    const a = points[count - 2], b = points[count - 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const n: N3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
    const ring = ringsP[count - 1], c = colorAt(count - 1);
    for (let s = 1; s < segments - 1; s++) tri3(shape, ring[0], ring[s], ring[s + 1], n, n, n, c, c, c);
  }
}

/** Points along a quadratic bend from `a` through the pull of `b` to `c`. */
export function bend(a: Vec3, b: Vec3, c: Vec3, steps: number): Vec3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, u = 1 - t;
    return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1], u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]] as Vec3;
  });
}

/**
 * A faceted foliage clump: `sides` 5 gives 20 triangles, 7 gives 28. Each corner is coloured by how far up it
 * faces (`under` below, `mid` on the flanks, `top` where the sun lands), so a crown reads lit without a texture.
 * The lower half is flattened by `flat` (0.6 = a crown, 1 = a ball). `rand` roughens the outline.
 */
export function clump(shape: Shape, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, under: string, mid: string, top: string, sides = 6, turn = 0, rand: (() => number) | null = null, flat = 0.62): void {
  const inside: Vec3 = [cx, cy, cz];
  const jitter = (): number => rand ? 0.86 + rand() * 0.28 : 1;
  const point = (angle: number, lift: number, spread: number): [Vec3, number] => {
    const j = jitter();
    const y = lift < 0 ? lift * flat : lift;
    return [[cx + Math.cos(angle) * rx * spread * j, cy + y * ry * j, cz + Math.sin(angle) * rz * spread * j], lift];
  };
  const tone = (lift: number): string => lift >= 0.25 ? mix(mid, top, (lift - 0.25) / 0.75) : mix(under, mid, (lift + 1) / 1.25);
  const apex = point(0, 1, 0), nadir = point(0, -1, 0);
  const upper = Array.from({ length: sides }, (_, i) => point(turn + (i / sides) * Math.PI * 2, 0.46, 0.9));
  const lower = Array.from({ length: sides }, (_, i) => point(turn + ((i + 0.5) / sides) * Math.PI * 2, -0.42, 0.94));
  const face = (a: [Vec3, number], b: [Vec3, number], c: [Vec3, number]): void => triFlat(shape, a[0], b[0], c[0], inside, tone(a[1]), tone(b[1]), tone(c[1]));
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    face(upper[i], upper[j], apex);
    face(upper[i], upper[j], lower[i]);
    face(lower[i], lower[j], upper[j]);
    face(lower[i], lower[j], nadir);
  }
}

/** A flat disc (fan) facing up at height y. */
export function disc(shape: Shape, cx: number, y: number, cz: number, radius: number, segments: number, color: string, turn = 0): void {
  const up: N3 = [0, 1, 0];
  const p = (i: number): Vec3 => [cx + Math.cos(turn + (i / segments) * Math.PI * 2) * radius, y, cz + Math.sin(turn + (i / segments) * Math.PI * 2) * radius];
  for (let i = 1; i < segments - 1; i++) tri3(shape, p(0), p(i), p(i + 1), up, up, up, color, color, color);
}

/** A round plate facing along +Z or -Z (a lens, a sign face): centre, radius, thickness toward the facing side. */
export function roundel(shape: Shape, cx: number, cy: number, z: number, radius: number, segments: number, color: string, facing: 1 | -1 = 1, rim: string | null = null, depth = 0): void {
  const n: N3 = [0, 0, facing];
  const p = (i: number, r: number, zz: number): Vec3 => [cx + Math.cos((i / segments) * Math.PI * 2 + Math.PI / segments) * r, cy + Math.sin((i / segments) * Math.PI * 2 + Math.PI / segments) * r, zz];
  const front = z + facing * depth;
  for (let i = 1; i < segments - 1; i++) tri3(shape, p(0, radius, front), p(i, radius, front), p(i + 1, radius, front), n, n, n, color, color, color);
  if (depth > 0) for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2 + Math.PI / segments, b = ((i + 1) / segments) * Math.PI * 2 + Math.PI / segments;
    const na: N3 = [Math.cos(a), Math.sin(a), 0], nb: N3 = [Math.cos(b), Math.sin(b), 0], c = rim ?? color;
    tri3(shape, p(i, radius, z), p(i + 1, radius, z), p(i + 1, radius, front), na, nb, nb, c, c, c);
    tri3(shape, p(i, radius, z), p(i + 1, radius, front), p(i, radius, front), na, nb, na, c, c, c);
  }
}

// ---- track-kit additions: cut stone, turned parts, cloth ------------------------------------------------------

/** Turns every vertex added since `from` about `pivot`: X, then Y, then Z (radians). Normals follow. */
export function rotateFrom(shape: Shape, from: number, rx: number, ry: number, rz: number, pivot: Vec3 = [0, 0, 0]): void {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const turn = (x: number, y: number, z: number): [number, number, number] => {
    let y1 = y * cx - z * sx, z1 = y * sx + z * cx;
    let x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
    const x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
    return [x3, y3, z2];
  };
  for (let i = from * 3; i < shape.positions.length; i += 3) {
    const p = turn(shape.positions[i] - pivot[0], shape.positions[i + 1] - pivot[1], shape.positions[i + 2] - pivot[2]);
    shape.positions[i] = p[0] + pivot[0]; shape.positions[i + 1] = p[1] + pivot[1]; shape.positions[i + 2] = p[2] + pivot[2];
    const n = turn(shape.normals[i], shape.normals[i + 1], shape.normals[i + 2]);
    shape.normals[i] = n[0]; shape.normals[i + 1] = n[1]; shape.normals[i + 2] = n[2];
  }
}

/** Scales every vertex added since `from` about `pivot`. */
export function scaleFrom(shape: Shape, from: number, sx: number, sy: number, sz: number, pivot: Vec3 = [0, 0, 0]): void {
  for (let i = from * 3; i < shape.positions.length; i += 3) {
    shape.positions[i] = (shape.positions[i] - pivot[0]) * sx + pivot[0];
    shape.positions[i + 1] = (shape.positions[i + 1] - pivot[1]) * sy + pivot[1];
    shape.positions[i + 2] = (shape.positions[i + 2] - pivot[2]) * sz + pivot[2];
  }
}

/**
 * A cut stone: a faceted, slightly irregular ball with flat facets, a flattened foot and a colour per facet from
 * its slope (`top` where it faces the sky, `side` on the flanks, `under` below). Boulders, rubble, knuckles, pods.
 */
export function stone(shape: Shape, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, under: string, side: string, top: string, rand: () => number, sides = 7, rough = 0.22, turn = 0): void {
  const inside: Vec3 = [cx, cy, cz];
  const lifts = [-0.55, 0.05, 0.62];
  const spreads = [0.82, 1, 0.68];
  const rings: Vec3[][] = lifts.map((lift, r) => Array.from({ length: sides }, (_, i) => {
    const angle = turn + ((i + (r % 2) * 0.5) / sides) * Math.PI * 2;
    const j = 1 - rough / 2 + rand() * rough;
    return [cx + Math.cos(angle) * rx * spreads[r] * j, cy + lift * ry * (1 - rough / 3 + rand() * rough / 1.5), cz + Math.sin(angle) * rz * spreads[r] * j] as Vec3;
  }));
  const apex: Vec3 = [cx + (rand() - 0.5) * rx * 0.3, cy + ry * (0.9 + rand() * 0.12), cz + (rand() - 0.5) * rz * 0.3];
  const nadir: Vec3 = [cx, cy - ry * 0.62, cz];
  const face = (a: Vec3, b: Vec3, c: Vec3): void => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let ny = uz * vx - ux * vz;
    const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx, length = Math.hypot(nx, ny, nz) || 1;
    if (nx * (a[0] - cx) + ny * (a[1] - cy) + nz * (a[2] - cz) < 0) ny = -ny;
    const up = ny / length;
    const tone = up > 0.45 ? mix(side, top, Math.min(1, (up - 0.45) / 0.4)) : up < -0.1 ? under : mix(under, side, Math.min(1, (up + 0.1) / 0.5));
    shape.tri(a, b, c, inside, tone);
  };
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const lower = rings[r], upper = rings[r + 1];
    if (r % 2 === 0) { face(lower[i], lower[j], upper[i]); face(lower[j], upper[j], upper[i]); }
    else { face(lower[i], lower[j], upper[j]); face(lower[i], upper[j], upper[i]); }
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    face(rings[2][i], rings[2][j], apex);
    face(rings[0][i], rings[0][j], nadir);
  }
}

/** A tapered limb with smooth round normals between two points: arms, legs, horns, branches. */
export function limb(shape: Shape, a: Vec3, b: Vec3, ra: number, rb: number, colorA: string, colorB: string = colorA, segments = 7, mid: Vec3 | null = null): void {
  const points = mid ? [a, mid, b] : [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as Vec3, b];
  pipe(shape, points, [ra, (ra + rb) / 2 * (mid ? 1.08 : 1), rb], segments, [colorA, mix(colorA, colorB, 0.5), colorB], true);
  // close the start too
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  shape.tube(a, [a[0] - (b[0] - a[0]) / l * 0.001, a[1] - (b[1] - a[1]) / l * 0.001, a[2] - (b[2] - a[2]) / l * 0.001], ra, ra * 0.98, segments, colorA, true);
}

/** A cone spike from `a` to the tip `b`: thorns, horns, teeth, crown points. */
export function spike(shape: Shape, a: Vec3, b: Vec3, radius: number, color: string, tipColor: string = color, segments = 5): void {
  const mid: Vec3 = [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55, a[2] + (b[2] - a[2]) * 0.55];
  pipe(shape, [a, mid, b], [radius, radius * 0.55, 0.001], segments, [color, mix(color, tipColor, 0.5), tipColor], false);
}

/** A hanging cloth panel in the XY plane at depth `z`, facing -Z and +Z: `top` width to `bottom` width, with a hem. */
export function cloth(shape: Shape, cx: number, yTop: number, z: number, topW: number, bottomW: number, length: number, color: string, hem: string, sway = 0.08, notch = 0): void {
  const rows = 4;
  const inside: Vec3 = [cx, yTop - length / 2, z + 5];
  const back: Vec3 = [cx, yTop - length / 2, z - 5];
  const row = (r: number): [Vec3, Vec3] => {
    const t = r / rows, w = topW + (bottomW - topW) * t, y = yTop - length * t, zz = z - Math.sin(t * Math.PI * 0.9) * sway * length;
    return [[cx - w / 2, y, zz], [cx + w / 2, y, zz]];
  };
  for (let r = 0; r < rows; r++) {
    const [a, b] = row(r), [c, d] = row(r + 1);
    const tone = r === rows - 1 ? hem : mix(color, "#000000", 0.05 * r);
    if (r === rows - 1 && notch > 0) {
      const m: Vec3 = [cx, c[1] + notch * length, (c[2] + a[2]) / 2];
      for (const face of [inside, back]) { shape.tri(a, b, m, face, tone); shape.tri(a, m, c, face, tone); shape.tri(b, d, m, face, tone); }
    } else for (const face of [inside, back]) shape.quad(a, b, d, c, face, tone);
  }
}
