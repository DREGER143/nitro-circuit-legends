// Keep the last distant shell of each variant. Each instance owns its GPU buffers and lamp data.
import type { Assembly, Shape } from "./modeling";
import type { Lamp } from "./design";

export interface TrafficMesh {
  lit: Shape;
  paint: Shape;
  lamps: Shape;
  ranges: Partial<Record<Lamp, [number, number]>>;
  shades: number[];
  glassStart?: number;
}

const distant = new Map<string, { look: string; mesh: TrafficMesh }>();
export function cachedDistant(id: string, look: string) {
  const entry = distant.get(id);
  return entry?.look === look ? entry.mesh : undefined;
}

export function attachTraffic(assembly: Assembly, mesh: TrafficMesh, paint: string, id: string, look?: string) {
  const lit = assembly.lit(assembly.root, mesh.lit)!;
  if (mesh.glassStart !== undefined) lit.geometry.userData.glassStart = mesh.glassStart;
  assembly.paint(assembly.root, mesh.paint, paint, 0.28, 0.1);
  const lamps = assembly.unlit(assembly.root, mesh.lamps);
  if (lamps) {
    lamps.name = "lamps";
    lamps.geometry.userData.lampRanges = Object.fromEntries(
      Object.entries(mesh.ranges).map(([name, range]) => [name, [...range]])
    );
    lamps.geometry.userData.lampShades = mesh.shades.slice();
  }
  if (look !== undefined) distant.set(id, {look, mesh});
}
