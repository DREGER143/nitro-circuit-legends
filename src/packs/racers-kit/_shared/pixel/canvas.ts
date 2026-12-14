// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-kit.ts.
export class TexelCanvas {
  readonly part: Uint8Array;
  readonly shade: Float32Array;
  readonly fx: Uint8Array;
  constructor(readonly w: number, readonly h: number, fill = 0) {
    this.part = new Uint8Array(w * h).fill(fill);
    this.shade = new Float32Array(w * h).fill(1);
    this.fx = new Uint8Array(w * h);
  }
  at(i: number, j: number) { return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : this.part[j * this.w + i]; }
  set(i: number, j: number, part: number, shade = 1, fx = 0) {
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return;
    const k = j * this.w + i;
    this.part[k] = part; this.shade[k] = shade; this.fx[k] = fx;
  }
  shadeAt(i: number, j: number, s: number) { if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.shade[j * this.w + i] = s; }
  rect(i0: number, i1: number, j0: number, j1: number, part: number, shade = 1, fx = 0) {
    for (let j = Math.max(0, j0); j < Math.min(this.h, j1); j++) for (let i = Math.max(0, i0); i < Math.min(this.w, i1); i++) this.set(i, j, part, shade, fx);
  }
}
