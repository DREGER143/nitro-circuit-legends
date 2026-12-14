import { daylightLenses } from "./lamps";
// Accepts the city's PackLoader structurally. Per-handle tints never modify a shared prototype.
import { Group, type MeshBasicMaterial, type Object3D } from "three";
import { paintHex, applyVehicleConfig, type VehicleConfig, vehicleInfo, vehicleParameters, type VehicleRequest } from "./lookup";
import type { Damage, Lod } from "./design";
import { batchLenses } from "./lens-batches";
import { batchRigidParts } from "./rigid-batches";
import { VehicleJoints } from "./vehicle-joints";
import { HandleSurfaces } from "./handle-surfaces";

interface PackObject {
  object: Object3D;
  parts: Readonly<Record<string, Object3D>>;
  sockets: Readonly<Record<string, Object3D>>;
  dispose(): void;
}
export interface VehicleLoader {
  spawn(module: string, parameters: Record<string, string | number | boolean>): PackObject;
}

function surfaceBatches(next: PackObject, lod: Lod, daylight: boolean, unlit?: MeshBasicMaterial) {
  if (lod !== "near") return {};
  let release: (() => void) | undefined;
  try {
    release = batchRigidParts(next.object);
    return { release, lenses: batchLenses(next.object, unlit, daylight) };
  } catch (error) {
    release?.();
    next.dispose();
    throw error;
  }
}

// Spawn an independently articulated and tintable vehicle handle.
export function spawnVehicle(
  loader: VehicleLoader,
  input: VehicleRequest & { lod?: Lod; damage?: Damage } = {},
  castShadow = true,
  unlit?: MeshBasicMaterial,
  config: VehicleConfig = {}
) {
  const request = applyVehicleConfig(config, input);
  const info = vehicleInfo(request.variant), variant = info.variant;
  const object = new Group();
  const parts: Record<string, Object3D> = {},
    sockets: Record<string, Object3D> = {};
  const joints = new VehicleJoints(info, parts, request.addOns !== undefined || request.roof !== undefined);
  const daylight = daylightLenses(variant);
  const surfaces = new HandleSurfaces(request.paint ?? variant.paints[0], castShadow, daylight);
  let lod = request.lod ?? "near",
    damage = request.damage ?? "intact";
  let instance: PackObject | undefined, releaseBatches: (() => void) | undefined;

  function release() {
    surfaces.release();
    releaseBatches?.();
    releaseBatches = undefined;
    instance?.object.removeFromParent();
    instance?.dispose();
    instance = undefined;
    joints.clear();
    for (const key of Object.keys(parts)) delete parts[key];
    for (const key of Object.keys(sockets)) delete sockets[key];
  }

  function configure(nextLod: Lod, nextDamage: Damage) {
    if (instance && nextLod === lod && nextDamage === damage) return;
    const next = loader.spawn(variant.module, vehicleParameters(variant, nextLod, nextDamage, request));
    const batches = surfaceBatches(next, nextLod, daylight, unlit);
    release();
    releaseBatches = batches.release;
    lod = nextLod;
    damage = nextDamage;
    instance = next;
    object.add(next.object);
    Object.assign(parts, next.parts);
    Object.assign(sockets, next.sockets);
    surfaces.bind(next.object, batches.lenses, damage === "wrecked");
    joints.bind(damage);
  }

  configure(lod, damage);
  return {
    object,
    parts,
    sockets,
    info,
    get lod() {
      return lod;
    },
    get damage() {
      return damage;
    },
    setPaint(hex: string) { surfaces.setPaint(paintHex(hex) ?? variant.paints[0]); },
    setLamps: surfaces.setLamps,
    tick: surfaces.tick,
    setDetached: joints.setDetached,
    setWheels: joints.setWheels,
    setCrank: joints.setCrank,
    setDoor: joints.setDoor,
    useDetailedShadow() {
      const detailed = lod === "near" && (damage !== "intact" || joints.doorOpen);
      surfaces.shadowDetail(detailed);
      return detailed;
    },
    configure,
    dispose() {
      release();
      object.removeFromParent();
    }
  };
}
