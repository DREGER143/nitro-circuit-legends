// Submit independently switched lenses on one rigid mount together, retaining their original optical colours.
import { BufferAttribute, type Color, DynamicDrawUsage, Matrix4, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { mergeColored } from "./shape";
import { channels, lampGain, lampColor } from "./lamps";
import type { Lamp } from "./design";

interface Range {
  offset: number;
  end: number;
  channel: number;
  last?: Color;
}

export function batchLenses(root: Object3D, unlit?: MeshBasicMaterial, daylight = false) {
  const mounts = new Map<Object3D, Mesh[]>();
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!(node as Mesh).isMesh || (node.name !== "light" && !node.userData.fixedLens)) return;
    const mount = node.userData.fixedLens ? node.parent! : node.parent!.parent!;
    const existing = mounts.get(mount);
    if (existing) existing.push(node as Mesh);
    else mounts.set(mount, [node as Mesh]);
  });
  const material = unlit?.clone() ?? new MeshBasicMaterial({ vertexColors: true });
  material.color.setScalar(lampGain);
  const batches: Array<{ mesh: Mesh; colors: BufferAttribute; original: Float32Array; ranges: Range[] }> = [];
  for (const [mount, pieces] of mounts) {
    const inverse = mount.matrixWorld.clone().invert();
    const ranges: Range[] = [];
    let offset = 0;
    const sources = pieces.map((piece) => {
      const copy = piece.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(inverse, piece.matrixWorld));
      const end = offset + (copy.index?.count ?? copy.attributes.position.count);
      const channel = channels.indexOf((piece.parent!.userData.circuit ?? piece.parent!.name) as Lamp);
      if (!piece.userData.fixedLens) ranges.push({ offset, end, channel });
      piece.userData.lensBatch = mount.name;
      piece.visible = false;
      offset = end;
      return copy;
    });
    const geometry = mergeColored(sources);
    for (const source of sources) source.dispose();
    const mesh = new Mesh(geometry, material);
    mesh.name = "mounted-lenses";
    mount.add(mesh);
    const colors = geometry.getAttribute("color") as BufferAttribute;
    colors.setUsage(DynamicDrawUsage);
    const original = new Float32Array(colors.array);
    for (let i=0; i<colors.array.length; i++) colors.array[i] /= lampGain;
    batches.push({ mesh, colors, original, ranges });
  }
  return {
    update(bits: number, phase: number) {
      for (let i = 0; i < batches.length; i++) {
        const { colors, original, ranges } = batches[i];
        let changed = false;
        for (let j = 0; j < ranges.length; j++) {
          const range = ranges[j];
          const color = lampColor(range.channel, bits, phase, daylight);
          if (range.last === color) continue;
          range.last = color;
          changed = true;
          for (let v = range.offset; v < range.end; v++) {
            colors.setXYZ(v, original[v * 3] * color.r / lampGain, original[v * 3 + 1] * color.g / lampGain, original[v * 3 + 2] * color.b / lampGain);
          }
        }
        if (changed) colors.needsUpdate = true;
      }
    },
    dispose() {
      for (const { mesh } of batches) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      material.dispose();
    }
  };
}
