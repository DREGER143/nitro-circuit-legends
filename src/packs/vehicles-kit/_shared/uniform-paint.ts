// Share one instanced body draw when all moving copies of a vehicle use the same paint.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage } from "three";

function count(g: BufferGeometry) {
  return g.index?.count ?? g.attributes.position.count;
}

function copySurface(source: BufferGeometry, target: BufferGeometry, start: number) {
  const { position, normal, color } = source.attributes;
  const dest = target.attributes;
  const end = count(source);
  for (let i = 0; i < end; i++) {
    const src = source.index?.getX(i) ?? i;
    const j = start + i;
    dest.position.setXYZ(j, position.getX(src), position.getY(src), position.getZ(src));
    dest.normal.setXYZ(j, normal.getX(src), normal.getY(src), normal.getZ(src));
    dest.color.setXYZ(j, color.getX(src), color.getY(src), color.getZ(src));
    if (dest.color.itemSize === 4) dest.color.setW(j, color.itemSize === 4 ? color.getW(src) : 1);
  }
}

export class UniformPaint {
  private geometry?: BufferGeometry;
  private readonly start: number;
  private readonly length: number;
  private readonly tint = new Color();
  private previous = -1;
  constructor(readonly fixed: BufferGeometry, private paint: BufferGeometry) {
    this.start = count(fixed);
    this.length = count(paint);
  }
  private join() {
    const geometry = new BufferGeometry();
    const n = this.start + this.length;
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(n * 3), 3));
    // A bucket can switch geometry without changing its WebGPU vertex layout.
    const channels = this.fixed.attributes.color.itemSize;
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(n * channels), channels).setUsage(DynamicDrawUsage));
    copySurface(this.fixed, geometry, 0);
    copySurface(this.paint, geometry, this.start);
    return geometry;
  }
  surface(hex: number) {
    const geometry = this.geometry ??= this.join();
    if (hex === this.previous) return geometry;
    this.previous = hex;
    this.tint.setHex(hex);
    const out = geometry.getAttribute("color") as BufferAttribute;
    const source = this.paint.attributes.color;
    for (let i = 0; i < this.length; i++) {
      const j = this.paint.index?.getX(i) ?? i;
      out.setXYZ(this.start + i, source.getX(j) * this.tint.r, source.getY(j) * this.tint.g, source.getZ(j) * this.tint.b);
    }
    out.addUpdateRange(this.start * out.itemSize, this.length * out.itemSize);
    out.needsUpdate = true;
    return geometry;
  }
  dispose() {
    this.geometry?.dispose();
  }
}
