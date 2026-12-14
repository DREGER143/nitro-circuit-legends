// Own articulated vehicles and traffic fleets, with one injectable game clock for fleet commits.
import {
  Group,
  type InstancedMesh,
  Matrix4,
  Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D
} from "three";
import { StreetShadows } from "./street-shadows";
import { coveredMaterial, fleetSurface } from "./fleet-glass";
import { fleetInstances } from "./fleet-instances";
import { VehicleFleet, type RecycleDraw } from "./fleet";
import { spawnVehicle, type VehicleLoader } from "./handle";
import { applyVehicleConfig, type VehicleConfig } from "./lookup";
import { damages, lods } from "./design";

function warmVehicle(
  id: string,
  config: VehicleConfig,
  loader: VehicleLoader,
  lit: MeshStandardMaterial,
  unlit: MeshBasicMaterial
) {
  const settings = applyVehicleConfig(config, { variant: id });
  const group = new Group();
  const sources: Array<{ dispose(): void }> = [],
    instances: InstancedMesh[] = [];
  function release() {
    for (const mesh of instances) mesh.dispose();
    for (const source of sources) source.dispose();
    group.removeFromParent();
    group.clear();
  }
  try {
    for (const lod of lods)
      for (const damage of damages) {
        const source = spawnVehicle(loader, { ...settings, lod, damage }, true, unlit);
        sources.push(source);
        group.add(source.object);
        if (lod !== "mid" || damage !== "intact") continue;
        // Fleet uses lit without instance colour, lit with it and unlit with it.
        // Each representative has a live slot so compile and upload see all three.
        for (const kind of ["lit", "paint", "lamps"]) {
          const model = source.object.getObjectByName(kind) as Mesh;
          if (!model) continue; // Equipment can have no switchable lens circuits.
          const geometry = kind === "lit" ? fleetSurface(model.geometry) : model.geometry;
          const material = kind === "lit" ? coveredMaterial(lit) : kind === "paint" ? lit : unlit;
          const mesh = fleetInstances(geometry, material, 1, kind !== "lamps", kind !== "lit");
          mesh.count = 1;
          mesh.setMatrixAt(0, new Matrix4());
          mesh.name = "warm-" + kind;
          instances.push(mesh);
          group.add(mesh);
        }
      }
  } catch (error) {
    release();
    throw error;
  }
  group.name = "warm-" + id;
  return { group, dispose: release };
}

/** The view owns its handles and fixtures. The caller owns the loader and material set. */
export function createVehicleView(
  loader: VehicleLoader,
  lit: MeshStandardMaterial,
  unlit: MeshBasicMaterial,
  gameSeconds?: () => number,
  { shadowCapacity = 0, config = {}, retire, recycle }: {
    shadowCapacity?: number; config?: VehicleConfig; retire?: (object: Object3D) => void; recycle?: RecycleDraw
  } = {}
) {
  const owned = new Set<{ dispose(): void }>();
  const shadows = shadowCapacity ? new StreetShadows(shadowCapacity) : undefined;
  const shadowSources = new Map<object, (batch: StreetShadows) => void>();
  const submitShadow = (submit: (batch: StreetShadows) => void) => submit(shadows!);
  const warmed = new Map<string, Group>();
  let active = true;
  function checkActive() {
    if (!active) throw new Error("Disposed vehicle view");
  }
  function own<T extends { dispose(): void }>(object: T): T {
    const release = object.dispose.bind(object);
    object.dispose = () => {
      shadowSources.delete(object);
      if (owned.delete(object)) release();
    };
    owned.add(object);
    return object;
  }
  function fixture(id: string) {
    const existing = warmed.get(id);
    if (existing) return existing;
    const fixture = own(warmVehicle(id, config, loader, lit, unlit));
    warmed.set(id, fixture.group);
    return fixture.group;
  }
  return {
    spawn(request: Parameters<typeof spawnVehicle>[1] & { stock?: boolean } = {}) {
      checkActive();
      const handle = own(spawnVehicle(loader, request, !shadows, unlit, request.stock ? {} : config));
      if (shadows)
        shadowSources.set(handle, (batch) => {
          if (!batch.includes(handle.object) || handle.useDetailedShadow()) return;
          handle.object.updateWorldMatrix(true, false);
          batch.append(handle.info.variant.id, handle.damage, handle.object.matrixWorld);
        });
      return handle;
    },
    fleet(capacity: number, { parkedSlots = 0, combineMovingPaint = false } = {}) {
      checkActive();
      const fleet = own(
        new VehicleFleet(capacity, lit, unlit, loader, gameSeconds, parkedSlots, !shadows, config, combineMovingPaint, retire, recycle)
      );
      if (shadows)
        shadowSources.set(fleet, (batch) => {
          if (batch.includes(fleet.object)) fleet.writeShadows(batch);
        });
      return fleet;
    },
    shadowObject: shadows?.object,
    commitShadows(extra?: (batch: StreetShadows) => void) {
      checkActive();
      if (!shadows) return;
      shadows.begin();
      shadowSources.forEach(submitShadow);
      extra?.(shadows);
      shadows.end();
    },
    warm(variants: readonly string[]): readonly Object3D[] {
      checkActive();
      return [...new Set(variants)].map(fixture);
    },
    dispose() {
      if (!active) return;
      active = false;
      for (const object of owned) object.dispose();
      shadows?.dispose();
      warmed.clear();
    }
  };
}
