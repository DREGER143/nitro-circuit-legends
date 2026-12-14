// Keep the three-channel pack format and carry window coverage in the fleet colour attribute.
import { BufferAttribute, BufferGeometry, type MeshBasicMaterial, type MeshStandardMaterial } from "three";
import { paneCoverage } from "./modeling";

const geometryCache = new WeakMap<BufferGeometry, BufferGeometry>();
type Surface = MeshStandardMaterial | MeshBasicMaterial;
const materialCache = new WeakMap<Surface, Surface>();

export function coveredMaterial<T extends Surface>(source: T): T {
  if (source.alphaToCoverage) return source;
  const cached = materialCache.get(source);
  if (cached) return cached as T;
  const material = source.clone() as T;
  material.alphaToCoverage = true;
  materialCache.set(source, material);
  function release() {
    source.removeEventListener("dispose", release);
    materialCache.delete(source);
    material.dispose();
  }
  source.addEventListener("dispose", release);
  return material;
}

export function fleetSurface(source: BufferGeometry) {
  const glassStart = source.userData.glassStart ?? Infinity;
  const color = source.attributes.color;
  if (color.itemSize === 4) return source;
  const cached = geometryCache.get(source);
  if (cached) return cached;
  // The source and its coverage mesh share a lifetime and immutable vertex positions.
  // Only its colour attribute needs a fourth component.
  const result = new BufferGeometry();
  result.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes)) {
    if (name !== "color") result.setAttribute(name, attribute);
  }
  result.userData = { ...source.userData };
  result.setDrawRange(source.drawRange.start, source.drawRange.count);
  const coverage = source.userData.paneCoverage ?? paneCoverage;
  const rgba = new Float32Array(color.count * 4);
  for (let i = 0; i < color.count; i++) {
    rgba[i * 4] = color.getX(i);
    rgba[i * 4 + 1] = color.getY(i);
    rgba[i * 4 + 2] = color.getZ(i);
    rgba[i * 4 + 3] = i < glassStart ? 1 : coverage;
  }
  result.setAttribute("color", new BufferAttribute(rgba, 4));
  geometryCache.set(source, result);
  function release() {
    source.removeEventListener("dispose", release);
    geometryCache.delete(source);
    result.dispose();
  }
  source.addEventListener("dispose", release);
  return result;
}
