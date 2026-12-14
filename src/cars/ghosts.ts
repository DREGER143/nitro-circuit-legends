// The ghost of the best lap: a car drawn faded in its seat colour (one blended silhouette per ghost, on a copy of the
// set's `unlitAlpha`), with no driver, no effects and no sound. Shapes are built once per class and variant.
import { BufferGeometry, Color, Group, Mesh, Vector3, type Camera, type MeshBasicMaterial } from "three";
import type { CarsRacer, CarViewDeps } from "../seams/cars";
import { seatColor } from "../seams/cars";
import { StaticBatch } from "../kit3d/packs";
import { mergeGeometries } from "../kit3d/geometry";
import { paintGeometry } from "../kit3d/materials";
import { carSpec, vehicleOf } from "./specs";
import { spawnVehicle, type VehicleLoader } from "../packs/vehicles-kit/_shared/handle";

export interface Ghosts {
  readonly object: Group;
  update(ghosts: readonly CarsRacer[]): void;
  dispose(): void;
}

const GHOST_OPACITY = 0.38;
/** Metres from the camera: the ghost is gone this close and whole from FADE_FAR, so it never covers the car ahead. */
const FADE_NEAR = 3.5;
const FADE_FAR = 8;
const _eye = new Vector3();

export function createGhosts(deps: Pick<CarViewDeps, "parent" | "materials" | "loader">): Ghosts {
  const object = new Group();
  object.name = "ghosts";
  deps.parent.add(object);
  const shapes = new Map<string, BufferGeometry>();
  const live: { mesh: Mesh; key: string; seat: number }[] = [];
  const materials = new Map<number, MeshBasicMaterial>();

  function shape(r: CarsRacer): BufferGeometry {
    const spec = carSpec(r.class, r.variant);
    const key = `${spec.class}/${spec.variant}`;
    let geometry = shapes.get(key);
    if (geometry) return geometry;
    const batch = new StaticBatch();
    if (spec.class === "regular") {
      const vehicle = spawnVehicle(deps.loader as unknown as VehicleLoader, { variant: vehicleOf(spec.variant) ?? "sports/american/1", lod: "mid" }, false);
      batch.addObject(vehicle.object);
      vehicle.dispose();
    } else {
      const spawned = deps.loader.spawn(spec.class === "kart" ? "racer-kart" : "racer-craft", { variant: spec.variant, detail: "far" });
      batch.addObject(spawned.object);
      spawned.dispose();
    }
    const meshes = batch.build(deps.materials);
    geometry = mergeGeometries(meshes.map(m => m.geometry));
    // Keep a little of the model's own light and dark (frame, tyres, panels) so the silhouette has form: the
    // seat colour on the material, the vertices from 0.45 (darkest parts) to 1.
    const colors = geometry.attributes.color;
    if (colors) {
      for (let i = 0; i < colors.count; i++) {
        const l = 0.3 * colors.getX(i) + 0.59 * colors.getY(i) + 0.11 * colors.getZ(i);
        const k = 0.45 + 0.55 * Math.min(1, l * 1.6);
        colors.setXYZ(i, k, k, k);
      }
    } else paintGeometry(geometry, 0xffffff);
    shapes.set(key, geometry);
    return geometry;
  }

  function material(seat: number): MeshBasicMaterial {
    let m = materials.get(seat);
    if (!m) {
      // The ghosts' own copy of the set's blended material (same shader), disposed with them.
      m = deps.materials.unlitAlpha.clone();
      m.color.setHex(new Color(seatColor(seat)).getHex());
      m.opacity = GHOST_OPACITY;
      materials.set(seat, m);
    }
    return m;
  }

  return {
    object,
    update(ghosts) {
      for (let i = 0; i < ghosts.length; i++) {
        const r = ghosts[i];
        const spec = carSpec(r.class, r.variant);
        const key = `${spec.class}/${spec.variant}`;
        let g = live[i];
        if (!g || g.key !== key || g.seat !== r.seat) {
          if (g) g.mesh.removeFromParent();
          g = { mesh: new Mesh(shape(r), material(r.seat)), key, seat: r.seat };
          g.mesh.name = "ghost";
          g.mesh.renderOrder = 3;
          // Faded by its distance to each view's camera, just before it is drawn (one material per seat, one ghost).
          const mesh = g.mesh;
          mesh.onBeforeRender = (_renderer, _scene, camera: Camera) => {
            camera.getWorldPosition(_eye);
            const k = Math.min(1, Math.max(0, (mesh.position.distanceTo(_eye) - FADE_NEAR) / (FADE_FAR - FADE_NEAR)));
            (mesh.material as MeshBasicMaterial).opacity = GHOST_OPACITY * k;
          };
          live[i] = g;
          object.add(g.mesh);
        }
        g.mesh.visible = true;
        g.mesh.position.set(r.position[0], r.position[1], r.position[2]);
        g.mesh.quaternion.set(r.rotation[0], r.rotation[1], r.rotation[2], r.rotation[3]);
      }
      for (let i = ghosts.length; i < live.length; i++) live[i].mesh.visible = false;
    },
    dispose() {
      for (const g of live) g.mesh.removeFromParent();
      for (const geometry of shapes.values()) geometry.dispose();
      for (const m of materials.values()) m.dispose();
      object.removeFromParent();
    },
  };
}

