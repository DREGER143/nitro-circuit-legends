// A small triangle builder for the world's own meshes: flat faces, one colour per face (crisp paint and low-poly
// shading), output as a non-indexed geometry with position, normal and colour for the kit's `lit` material.
import { BufferAttribute, BufferGeometry, Color } from 'three';

export type V3 = [number, number, number];

const scratch = new Color();

/** Linear RGB of a hex colour, scaled (shade < 1 darkens). */
export function rgb(hex: number, shade = 1): V3 {
  scratch.setHex(hex);
  return [scratch.r * shade, scratch.g * shade, scratch.b * shade];
}

export function mixRgb(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Deterministic noise in [0, 1) from integers. */
export function noise(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class MeshBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];

  get triangles(): number { return this.pos.length / 9; }

  /** A triangle whose colour blends between its corners (smooth gradients on flat-shaded faces). */
  triBlend(a: V3, b: V3, c: V3, ca: V3, cb: V3, cc: V3): void {
    const n = this.pos.length;
    this.tri(a, b, c, ca);
    if (this.pos.length === n) return;
    const col = this.col;
    col.splice(col.length - 6, 6, cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  }

  quadBlend(a: V3, b: V3, c: V3, d: V3, ca: V3, cb: V3, cc: V3, cd: V3): void {
    this.triBlend(a, b, c, ca, cb, cc);
    this.triBlend(a, c, d, ca, cc, cd);
  }

  tri(a: V3, b: V3, c: V3, color: V3): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) return;
    nx /= l; ny /= l; nz /= l;
    this.pos.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) { this.nor.push(nx, ny, nz); this.col.push(color[0], color[1], color[2]); }
  }

  /** a, b, c, d counter-clockwise seen from the front. */
  quad(a: V3, b: V3, c: V3, d: V3, color: V3): void {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  /** An axis-free box from a base centre, a forward and right unit vector on the ground, sizes and a colour. */
  box(cx: number, cy: number, cz: number, fx: number, fz: number, length: number, width: number, height: number, color: V3, top: V3 = color): void {
    const rx = -fz, rz = fx;
    const l = length / 2, w = width / 2;
    const at = (a: number, b: number, y: number): V3 => [cx + fx * a + rx * b, cy + y, cz + fz * a + rz * b];
    const p = [at(-l, -w, 0), at(-l, w, 0), at(l, w, 0), at(l, -w, 0)];
    const q = [at(-l, -w, height), at(-l, w, height), at(l, w, height), at(l, -w, height)];
    this.quad(q[0], q[1], q[2], q[3], top);
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      this.quad(p[k], p[m], q[m], q[k], color);
    }
  }

  build(): BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
