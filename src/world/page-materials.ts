// Materials live for the page: one per role, made the first time a world asks for it and re-used by every later world.
// Disposing a material lets the renderer drop its shader program, and the next world would compile it again (a new
// shader module and pipeline at every course change). A world changes only its per-track data on these (a colour, a
// texture) and gives them back clean; its geometry and textures stay its own and go with it.
import type { Material } from 'three';
import type { MaterialSet } from '../kit3d/materials';

const pools = new WeakMap<MaterialSet, Map<string, Material>>();

/** The page's material for `key` (made by `make` the first time) for this kit's material set. */
export function pageMaterial<T extends Material>(set: MaterialSet, key: string, make: () => T): T {
  let pool = pools.get(set);
  if (!pool) pools.set(set, (pool = new Map()));
  let material = pool.get(key) as T | undefined;
  if (!material) pool.set(key, (material = make()));
  return material;
}
