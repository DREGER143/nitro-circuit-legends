/** kit3d/geometry.ts — merging static geometry into one draw call per material of the set. */
import { BufferAttribute, BufferGeometry } from "three";

/**
 * Concatenates position, normal and colour of `parts` into one indexed geometry and disposes the parts.
 * A part without colours is white; a part without normals keeps zero normals (fine for unlit batches).
 */
export function mergeGeometries(parts: readonly BufferGeometry[]): BufferGeometry {
  let vertexCount = 0;
  let indexCount = 0;
  for (const part of parts) {
    vertexCount += part.attributes.position.count;
    indexCount += part.index ? part.index.count : part.attributes.position.count;
  }
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  let vertex = 0;
  let index = 0;
  for (const part of parts) {
    const position = part.attributes.position;
    const count = position.count;
    for (let i = 0; i < count; i++) {
      positions[(vertex + i) * 3] = position.getX(i);
      positions[(vertex + i) * 3 + 1] = position.getY(i);
      positions[(vertex + i) * 3 + 2] = position.getZ(i);
    }
    const normal = part.attributes.normal;
    if (normal) for (let i = 0; i < count; i++) {
      normals[(vertex + i) * 3] = normal.getX(i);
      normals[(vertex + i) * 3 + 1] = normal.getY(i);
      normals[(vertex + i) * 3 + 2] = normal.getZ(i);
    }
    const color = part.attributes.color;
    if (color) for (let i = 0; i < count; i++) {
      colors[(vertex + i) * 3] = color.getX(i);
      colors[(vertex + i) * 3 + 1] = color.getY(i);
      colors[(vertex + i) * 3 + 2] = color.getZ(i);
    }
    else colors.fill(1, vertex * 3, (vertex + count) * 3);
    if (part.index) {
      const source = part.index.array;
      for (let i = 0; i < source.length; i++) indices[index + i] = source[i] + vertex;
      index += source.length;
    } else {
      for (let i = 0; i < count; i++) indices[index + i] = vertex + i;
      index += count;
    }
    vertex += count;
    part.dispose();
  }
  const merged = new BufferGeometry();
  merged.setAttribute("position", new BufferAttribute(positions, 3));
  merged.setAttribute("normal", new BufferAttribute(normals, 3));
  merged.setAttribute("color", new BufferAttribute(colors, 3));
  merged.setIndex(new BufferAttribute(indices, 1));
  return merged;
}
