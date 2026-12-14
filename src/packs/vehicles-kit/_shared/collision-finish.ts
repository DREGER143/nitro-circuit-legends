// Collision finish in the vehicle frame, before door and wheel coordinates become part-local.
import { Color } from "three";
import { type Shape } from "./modeling";
import { type Design } from "./design";

export const chassisDrop = 0.07;
export const burnt = "#171b1d";
const soot = new Color(burnt);
const residue = new Color("#969a97");

// Bake irregular ash into the existing enamel triangles, keeping unburnt edges continuous across parts.
export function ashPatches(enamel: Shape, fixed: Shape, design: Design) {
  const positions = enamel.positions;
  let retained = 0;
  function coverage(x: number, y: number, z: number) {
    const longitudinal = z / (design.length * 0.5);
    const lateral = x / (design.width * 0.5);
    const front = 1 - Math.hypot((longitudinal - 0.57) * 2.7, (y - design.belt) * 2.8);
    const rear = 1 - Math.hypot((longitudinal + 0.68) * 4.4, (y - design.belt + 0.16) * 3.8);
    const roof = 1 - Math.hypot((lateral + 0.47) * 1.25, (y - design.height) * 5, longitudinal * 3);
    const mottling = 0.18 * Math.sin(12 * z + 3 * x) + 0.12 * Math.cos(14 * y - 7 * x);
    return Math.max(0, Math.min(1, Math.max(front, rear * 0.75, roof * 0.83) + mottling - 0.16));
  }
  for (let start = 0; start < positions.length; start += 9) {
    const deposit = [0, 3, 6].map((offset) => {
      const index = start + offset;
      return coverage(positions[index], positions[index + 1], positions[index + 2]);
    });
    if (deposit.some((value) => value > 0)) {
      for (let vertex = 0; vertex < 3; vertex++) {
        const index = start + vertex * 3;
        const amount = deposit[vertex] ** 1.5;
        fixed.positions.push(...positions.slice(index, index + 3));
        fixed.normals.push(...enamel.normals.slice(index, index + 3));
        fixed.colors.push(
          soot.r + (residue.r - soot.r) * amount,
          soot.g + (residue.g - soot.g) * amount,
          soot.b + (residue.b - soot.b) * amount
        );
      }
    } else {
      for (const attribute of [positions, enamel.normals, enamel.colors])
        attribute.copyWithin(retained, start, start + 9);
      retained += 9;
    }
  }
  for (const attribute of [positions, enamel.normals, enamel.colors]) attribute.length = retained;
}

// Flatten and spread the contact patch while keeping the hub and the upper tread circular.
export function sagTyre(shape: Shape, start: number, centreX: number, centreY: number, radius: number) {
  const depth = chassisDrop + 0.019;
  for (let index = start * 3; index < shape.positions.length; index += 3) {
    const height = shape.positions[index + 1] - centreY;
    const contact = Math.max(0, Math.min(1, (-radius + depth - height) / depth));
    shape.positions[index + 1] += contact * chassisDrop;
    shape.positions[index] += Math.sign(shape.positions[index] - centreX) * 0.043 * contact;
  }
}
