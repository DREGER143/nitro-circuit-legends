// A dynamic batch of camera-facing quads, rewritten every frame: every effect of a material is one draw call.
import { BufferAttribute, BufferGeometry, Mesh, Vector3, type Material } from "three";

/**
 * Arguments of the hot shapes (`hexA`, `streakA`, `spriteA`), passed through this array instead of as call
 * arguments: a double passed to a call that is not inlined is boxed on the heap, a typed array store is not.
 * Layout: 0-2 centre or head, 3-5 tail, 6 size or width, 7 spin or taper, 8-10 colour, 11-13 right (or eye), 14-16 up.
 */
export const ARG = new Float64Array(17);
/** Scratch corner numbers for the six-sided shapes, and the angle tables they use. */
const HV = new Float64Array(18);
const COS6 = Array.from({ length: 6 }, (_, k) => Math.cos((k * Math.PI) / 3));
const SIN6 = Array.from({ length: 6 }, (_, k) => Math.sin((k * Math.PI) / 3));
const COS12 = Array.from({ length: 12 }, (_, k) => Math.cos((k * Math.PI) / 6));
const SIN12 = Array.from({ length: 12 }, (_, k) => Math.sin((k * Math.PI) / 6));
const GLOW_LAYERS = [1, 0.35, 0.68, 0.6, 0.38, 0.9];

export class QuadBatch {
  readonly mesh: Mesh;
  private readonly position: Float32Array;
  private readonly color: Float32Array;
  private readonly geometry: BufferGeometry;
  private count = 0;

  constructor(readonly capacity: number, material: Material, name: string) {
    const geometry = new BufferGeometry();
    this.position = new Float32Array(capacity * 12);
    this.color = new Float32Array(capacity * 12);
    const normal = new Float32Array(capacity * 12);
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
    const index = new Uint32Array(capacity * 6);
    for (let i = 0; i < capacity; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    geometry.setAttribute("position", new BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new BufferAttribute(normal, 3));
    geometry.setAttribute("color", new BufferAttribute(this.color, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    // Never drawn empty (WebGPU warns on an index count of 0): hidden until a frame has quads, and when warmed up
    // before its first use it draws one zero-size quad.
    geometry.setDrawRange(0, 6);
    this.geometry = geometry;
    this.mesh = new Mesh(geometry, material);
    this.mesh.visible = false;
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  get used(): number {
    return this.count;
  }

  begin(): void {
    this.count = 0;
  }

  /**
   * Reserves one quad and returns its offset in the position and colour arrays (-1 when full). Shapes write their
   * corners straight into `pos` and `col`: no number passes through a call, so nothing is boxed per vertex.
   */
  reserve(r: number, g: number, b: number): number {
    if (this.count >= this.capacity) return -1;
    const o = this.count * 12;
    const col = this.color;
    col[o] = r; col[o + 1] = g; col[o + 2] = b;
    col[o + 3] = r; col[o + 4] = g; col[o + 5] = b;
    col[o + 6] = r; col[o + 7] = g; col[o + 8] = b;
    col[o + 9] = r; col[o + 10] = g; col[o + 11] = b;
    this.count++;
    return o;
  }

  /** The vertex positions of this frame's quads (write through `reserve`'s offset). */
  get pos(): Float32Array {
    return this.position;
  }

  /** One quad from twelve plain numbers (used by the rarer shapes). */
  private q(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number, r: number, g: number, bl: number): void {
    const o = this.reserve(r, g, bl);
    if (o < 0) return;
    const p = this.position;
    p[o] = ax; p[o + 1] = ay; p[o + 2] = az;
    p[o + 3] = bx; p[o + 4] = by; p[o + 5] = bz;
    p[o + 6] = cx; p[o + 7] = cy; p[o + 8] = cz;
    p[o + 9] = dx; p[o + 10] = dy; p[o + 11] = dz;
  }

  /** A camera-facing hexagon from `ARG` (centre, size, spin, colour, right, up). */
  hexA(): void {
    const A = ARG;
    const ox = A[0], oy = A[1], oz = A[2], size = A[6], cs = Math.cos(A[7]), sn = Math.sin(A[7]);
    const rx = A[11], ry = A[12], rz = A[13], ux = A[14], uy = A[15], uz = A[16];
    const v = HV;
    for (let k = 0; k < 6; k++) {
      const ca = (cs * COS6[k] - sn * SIN6[k]) * size, sa = (sn * COS6[k] + cs * SIN6[k]) * size;
      v[k * 3] = ox + rx * ca + ux * sa;
      v[k * 3 + 1] = oy + ry * ca + uy * sa;
      v[k * 3 + 2] = oz + rz * ca + uz * sa;
    }
    const p = this.position;
    let o = this.reserve(A[8], A[9], A[10]);
    if (o < 0) return;
    for (let k = 0; k < 12; k++) p[o + k] = v[k];
    o = this.reserve(A[8], A[9], A[10]);
    if (o < 0) return;
    for (let k = 0; k < 9; k++) p[o + k] = v[9 + k];
    p[o + 9] = v[0]; p[o + 10] = v[1]; p[o + 11] = v[2];
  }

  /** A camera-facing square from `ARG` (centre, size, spin, colour, right, up). */
  spriteA(): void {
    const A = ARG;
    const ox = A[0], oy = A[1], oz = A[2], c = Math.cos(A[7]) * A[6], s = Math.sin(A[7]) * A[6];
    const rx = A[11], ry = A[12], rz = A[13], ux = A[14], uy = A[15], uz = A[16];
    const o = this.reserve(A[8], A[9], A[10]);
    if (o < 0) return;
    const p = this.position;
    const r0 = -c + s, u0 = -s - c, r1 = c + s, u1 = s - c, r2 = c - s, u2 = s + c, r3 = -c - s, u3 = -s + c;
    p[o] = ox + rx * r0 + ux * u0; p[o + 1] = oy + ry * r0 + uy * u0; p[o + 2] = oz + rz * r0 + uz * u0;
    p[o + 3] = ox + rx * r1 + ux * u1; p[o + 4] = oy + ry * r1 + uy * u1; p[o + 5] = oz + rz * r1 + uz * u1;
    p[o + 6] = ox + rx * r2 + ux * u2; p[o + 7] = oy + ry * r2 + uy * u2; p[o + 8] = oz + rz * r2 + uz * u2;
    p[o + 9] = ox + rx * r3 + ux * u3; p[o + 10] = oy + ry * r3 + uy * u3; p[o + 11] = oz + rz * r3 + uz * u3;
  }

  /** A streak from `ARG` (head 0-2, tail 3-5, width 6, taper 7, colour 8-10, eye 11-13) facing the eye. */
  streakA(): void {
    const A = ARG;
    const hx = A[0], hy = A[1], hz = A[2], tx = A[3], ty = A[4], tz = A[5], taper = A[7];
    const ax = hx - tx, ay = hy - ty, az = hz - tz;
    const bx = A[11] - hx, by = A[12] - hy, bz = A[13] - hz;
    let cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const len = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (len < 1e-6) return;
    const k = A[6] / len;
    cx *= k; cy *= k; cz *= k;
    const o = this.reserve(A[8], A[9], A[10]);
    if (o < 0) return;
    const p = this.position;
    p[o] = hx + cx; p[o + 1] = hy + cy; p[o + 2] = hz + cz;
    p[o + 3] = hx - cx; p[o + 4] = hy - cy; p[o + 5] = hz - cz;
    p[o + 6] = tx - cx * taper; p[o + 7] = ty - cy * taper; p[o + 8] = tz - cz * taper;
    p[o + 9] = tx + cx * taper; p[o + 10] = ty + cy * taper; p[o + 11] = tz + cz * taper;
  }

  /** Corners a, b, c, d in order around the quad; colour may exceed 1 (it glows under the tone mapping). */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, r: number, g: number, bl: number): void {
    this.q(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z, r, g, bl);
  }

  /** A square facing the camera (`right` and `up` are the camera's unit axes), rotated by `spin`. */
  sprite(center: Vector3, size: number, right: Vector3, up: Vector3, r: number, g: number, b: number, spin = 0): void {
    this.spriteN(center.x, center.y, center.z, size, right, up, r, g, b, spin);
  }

  spriteN(ox: number, oy: number, oz: number, size: number, right: Vector3, up: Vector3, r: number, g: number, b: number, spin = 0): void {
    const c = Math.cos(spin) * size, s = Math.sin(spin) * size;
    const rx = right.x, ry = right.y, rz = right.z, ux = up.x, uy = up.y, uz = up.z;
    // Corners (-1,-1), (1,-1), (1,1), (-1,1) rotated by spin: (right, up) weights.
    const r0 = -c + s, u0 = -s - c, r1 = c + s, u1 = s - c, r2 = c - s, u2 = s + c, r3 = -c - s, u3 = -s + c;
    this.q(ox + rx * r0 + ux * u0, oy + ry * r0 + uy * u0, oz + rz * r0 + uz * u0,
      ox + rx * r1 + ux * u1, oy + ry * r1 + uy * u1, oz + rz * r1 + uz * u1,
      ox + rx * r2 + ux * u2, oy + ry * r2 + uy * u2, oz + rz * r2 + uz * u2,
      ox + rx * r3 + ux * u3, oy + ry * r3 + uy * u3, oz + rz * r3 + uz * u3, r, g, b);
  }

  /** A flat hexagon facing the camera (a low-poly puff), as two quads. */
  hex(center: Vector3, size: number, right: Vector3, up: Vector3, r: number, g: number, b: number, spin = 0): void {
    this.hexN(center.x, center.y, center.z, size, right, up, r, g, b, spin);
  }

  hexN(ox: number, oy: number, oz: number, size: number, right: Vector3, up: Vector3, r: number, g: number, b: number, spin = 0): void {
    const v = HV;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    for (let k = 0; k < 6; k++) {
      // cos/sin of spin + k·60° from the table.
      const ca = (cs * COS6[k] - sn * SIN6[k]) * size, sa = (sn * COS6[k] + cs * SIN6[k]) * size;
      v[k * 3] = ox + right.x * ca + up.x * sa;
      v[k * 3 + 1] = oy + right.y * ca + up.y * sa;
      v[k * 3 + 2] = oz + right.z * ca + up.z * sa;
    }
    this.q(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11], r, g, b);
    this.q(v[9], v[10], v[11], v[12], v[13], v[14], v[15], v[16], v[17], v[0], v[1], v[2], r, g, b);
  }

  /**
   * A flame from `base` toward `tip`: a rounded base and a point, turned to face the camera at `eye`. Seen down
   * its axis (the chase camera behind a car) the point turns upward, so it still reads as a flame.
   */
  flame(base: Vector3, tip: Vector3, width: number, eye: Vector3, r: number, g: number, b: number): void {
    const bx0 = base.x, by0 = base.y, bz0 = base.z;
    // a: unit from base to the eye.
    let ax = eye.x - bx0, ay = eye.y - by0, az = eye.z - bz0;
    let n = Math.hypot(ax, ay, az) || 1;
    ax /= n; ay /= n; az /= n;
    // b: the flame's axis, then its part across the view.
    let tx = tip.x - bx0, ty = tip.y - by0, tz = tip.z - bz0;
    const length = Math.hypot(tx, ty, tz);
    const along = tx * ax + ty * ay + tz * az;
    tx -= ax * along; ty -= ay * along; tz -= az * along;
    if (Math.hypot(tx, ty, tz) < length * 0.35) {
      // Looking down the axis: lift the point toward the world's up, projected on the view plane.
      let ux = -ax * ay, uy = 1 - ay * ay, uz = -az * ay;
      const un = Math.hypot(ux, uy, uz) || 1;
      ux = (ux / un) * length * 0.22; uy = (uy / un) * length * 0.22; uz = (uz / un) * length * 0.22;
      tx += ux; ty += uy; tz += uz;
    }
    n = Math.hypot(tx, ty, tz);
    const shown = Math.max(width * 1.2, n);
    if (n < 1e-6) return;
    tx /= n; ty /= n; tz /= n;
    // c = a × b, counter-clockwise as the camera sees it (the set's unlit material draws front faces only).
    let cx = ay * tz - az * ty, cy = az * tx - ax * tz, cz = ax * ty - ay * tx;
    n = Math.hypot(cx, cy, cz) || 1;
    cx /= n; cy /= n; cz /= n;
    const w = width, w72 = width * 0.72, w25 = width * 0.25, w70 = width * 0.7;
    const p0x = bx0 + tx * shown, p0y = by0 + ty * shown, p0z = bz0 + tz * shown;
    const p1x = bx0 + cx * w + tx * w25, p1y = by0 + cy * w + ty * w25, p1z = bz0 + cz * w + tz * w25;
    const p2x = bx0 + cx * w72 - tx * w70, p2y = by0 + cy * w72 - ty * w70, p2z = bz0 + cz * w72 - tz * w70;
    const p3x = bx0 - tx * w, p3y = by0 - ty * w, p3z = bz0 - tz * w;
    const p4x = bx0 - cx * w72 - tx * w70, p4y = by0 - cy * w72 - ty * w70, p4z = bz0 - cz * w72 - tz * w70;
    const p5x = bx0 - cx * w + tx * w25, p5y = by0 - cy * w + ty * w25, p5z = bz0 - cz * w + tz * w25;
    this.q(p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, p3x, p3y, p3z, r, g, b);
    this.q(p0x, p0y, p0z, p3x, p3y, p3z, p4x, p4y, p4z, p5x, p5y, p5z, r, g, b);
  }

  /** A streak from `head` to `tail`, `width` wide, turned to face the camera at `eye`. */
  streak(head: Vector3, tail: Vector3, width: number, eye: Vector3, r: number, g: number, b: number, taper = 0.2): void {
    this.streakN(head.x, head.y, head.z, tail.x, tail.y, tail.z, width, eye, r, g, b, taper);
  }

  streakN(hx: number, hy: number, hz: number, tx: number, ty: number, tz: number, width: number, eye: Vector3,
    r: number, g: number, b: number, taper = 0.2): void {
    const ax = hx - tx, ay = hy - ty, az = hz - tz;
    const bx = eye.x - hx, by = eye.y - hy, bz = eye.z - hz;
    let cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const len = Math.hypot(cx, cy, cz);
    if (len < 1e-6) return;
    const k = width / len;
    cx *= k; cy *= k; cz *= k;
    this.q(hx + cx, hy + cy, hz + cz, hx - cx, hy - cy, hz - cz, tx - cx * taper, ty - cy * taper, tz - cz * taper,
      tx + cx * taper, ty + cy * taper, tz + cz * taper, r, g, b);
  }

  /** A flat hexagon lying on the ground (a soft ground flash in a blended batch). */
  groundHex(center: Vector3, radius: number, r: number, g: number, b: number, lift = 0.04, spin = 0): void {
    const v = HV, y = center.y + lift;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    for (let k = 0; k < 6; k++) {
      // spin - k·60°.
      const ca = cs * COS6[k] + sn * SIN6[k], sa = sn * COS6[k] - cs * SIN6[k];
      v[k * 3] = center.x + ca * radius; v[k * 3 + 1] = y; v[k * 3 + 2] = center.z + sa * radius;
    }
    this.q(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11], r, g, b);
    this.q(v[9], v[10], v[11], v[12], v[13], v[14], v[15], v[16], v[17], v[0], v[1], v[2], r, g, b);
  }

  /** A ring of `segments` quads in the plane spanned by the unit vectors `u` and `v`, facing its outside. */
  circle(center: Vector3, radius: number, width: number, segments: number, u: Vector3, v: Vector3, r: number, g: number, b: number): void {
    const ox = center.x, oy = center.y, oz = center.z, ux = u.x, uy = u.y, uz = u.z, vx = v.x, vy = v.y, vz = v.z;
    const ro = radius + width / 2, ri = Math.max(0, radius - width / 2);
    const step = (Math.PI * 2) / segments, cs = Math.cos(step), sn = Math.sin(step);
    let c0 = 1, s0 = 0;
    for (let i = 0; i < segments; i++) {
      const c1 = c0 * cs - s0 * sn, s1 = s0 * cs + c0 * sn;
      const ax = ox + ux * c0 * ri + vx * s0 * ri, ay = oy + uy * c0 * ri + vy * s0 * ri, az = oz + uz * c0 * ri + vz * s0 * ri;
      const bx = ox + ux * c1 * ri + vx * s1 * ri, by = oy + uy * c1 * ri + vy * s1 * ri, bz = oz + uz * c1 * ri + vz * s1 * ri;
      const cx = ox + ux * c1 * ro + vx * s1 * ro, cy = oy + uy * c1 * ro + vy * s1 * ro, cz = oz + uz * c1 * ro + vz * s1 * ro;
      const dx = ox + ux * c0 * ro + vx * s0 * ro, dy = oy + uy * c0 * ro + vy * s0 * ro, dz = oz + uz * c0 * ro + vz * s0 * ro;
      this.q(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, r, g, b);
      this.q(dx, dy, dz, cx, cy, cz, bx, by, bz, ax, ay, az, r, g, b);
      c0 = c1; s0 = s1;
    }
  }

  /**
   * A soft round glow on the ground: three stacked twelve-sided discs, dimmer outward, so the blended batch's single
   * opacity builds a falloff from a bright centre to nothing.
   */
  groundGlow(center: Vector3, radius: number, r: number, g: number, b: number, lift = 0.03): void {
    this.groundOval(center, 1, 0, radius, radius, r, g, b, lift);
  }

  /** A soft oval on the ground, `ahead` metres long along (fx, fz) and `across` wide: a headlamp's pool of light. */
  groundOval(center: Vector3, fx: number, fz: number, ahead: number, across: number, r: number, g: number, b: number, lift = 0.035): void {
    const rx = fz, rz = -fx, ox = center.x, oz = center.z;
    for (let layer = 0; layer < 3; layer++) {
      const scale = GLOW_LAYERS[layer * 2], k = GLOW_LAYERS[layer * 2 + 1];
      const y = center.y + lift + layer * 0.002;
      for (let i = 0; i < 12; i++) {
        const j = (i + 1) % 12;
        // Angles run clockwise seen from above (-i·30°), so the discs face up.
        const c0 = COS12[i] * ahead * scale, s0 = -SIN12[i] * across * scale;
        const c1 = COS12[j] * ahead * scale, s1 = -SIN12[j] * across * scale;
        const ax = ox + fx * c0 + rx * s0, az = oz + fz * c0 + rz * s0;
        const bx = ox + fx * c1 + rx * s1, bz = oz + fz * c1 + rz * s1;
        this.q(ox, y, oz, ax, y, az, bx, y, bz, bx, y, bz, r * k, g * k, b * k);
      }
    }
  }

  /** A flat ring lying on the ground, as `segments` quads. */
  ring(center: Vector3, radius: number, width: number, segments: number, r: number, g: number, b: number, lift = 0.05): void {
    const ox = center.x, y = center.y + lift, oz = center.z;
    const ro = radius + width / 2, ri = Math.max(0, radius - width / 2);
    const step = (Math.PI * 2) / segments, cs = Math.cos(step), sn = Math.sin(step);
    let c0 = 1, s0 = 0;
    for (let i = 0; i < segments; i++) {
      const c1 = c0 * cs - s0 * sn, s1 = s0 * cs + c0 * sn;
      this.q(ox + c0 * ri, y, oz + s0 * ri, ox + c1 * ri, y, oz + s1 * ri, ox + c1 * ro, y, oz + s1 * ro, ox + c0 * ro, y, oz + s0 * ro, r, g, b);
      c0 = c1; s0 = s1;
    }
  }

  end(): void {
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    this.geometry.setDrawRange(0, this.count * 6);
    const pos = this.geometry.attributes.position as BufferAttribute;
    const col = this.geometry.attributes.color as BufferAttribute;
    pos.clearUpdateRanges();
    col.clearUpdateRanges();
    pos.addUpdateRange(0, this.count * 12);
    col.addUpdateRange(0, this.count * 12);
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  get triangles(): number {
    return this.count * 2;
  }

  dispose(): void {
    this.geometry.dispose();
    this.mesh.removeFromParent();
  }
}
