/**
 * kit3d/lights.ts — the one light and shadow setup: a hemisphere light, an ambient light and one sun with one
 * soft shadow map that follows the player. The number and kinds of lights are part of every lit shader's text,
 * so a template changes colours, intensities, direction and the shadow map size (uniforms), never the rig.
 */
import { AmbientLight, DirectionalLight, FogExp2, HemisphereLight, type Scene } from "three";
import type { FrameBudget } from "./budget";

export interface LightColors { sky: number; ground: number; ambient: number; sun: number; fog: number }

export interface LightRig {
  readonly hemisphere: HemisphereLight;
  readonly ambient: AmbientLight;
  readonly sun: DirectionalLight;
  readonly fog: FogExp2;
  setColors(colors: LightColors): void;
  /** Where the sun stands relative to the point of interest (a mood sets it once): direction and distance. */
  setSun(x: number, y: number, z: number): void;
  /** Keeps the shadow frustum centred on the point of interest. */
  follow(x: number, z: number): void;
}

const SUN_OFFSET = { x: 45, y: 75, z: 38 };

export function createLightRig(scene: Scene, budget: FrameBudget, colors: LightColors, shadowHalfExtent = 72): LightRig {
  const hemisphere = new HemisphereLight(colors.sky, colors.ground, 0.85);
  const ambient = new AmbientLight(colors.ambient, 0.28);
  const sun = new DirectionalLight(colors.sun, 1.65);
  const offset = { ...SUN_OFFSET };
  sun.position.set(offset.x, offset.y, offset.z);
  sun.castShadow = true;
  sun.shadow.mapSize.set(budget.shadowMapSize, budget.shadowMapSize);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 210;
  sun.shadow.camera.left = -shadowHalfExtent;
  sun.shadow.camera.right = shadowHalfExtent;
  sun.shadow.camera.top = shadowHalfExtent;
  sun.shadow.camera.bottom = -shadowHalfExtent;
  sun.shadow.bias = -0.0005;
  const fog = new FogExp2(colors.fog, 0.0038);
  scene.fog = fog;
  scene.add(hemisphere, ambient, sun, sun.target);
  return {
    hemisphere, ambient, sun, fog,
    setColors(next) {
      hemisphere.color.setHex(next.sky);
      hemisphere.groundColor.setHex(next.ground);
      ambient.color.setHex(next.ambient);
      sun.color.setHex(next.sun);
      fog.color.setHex(next.fog);
    },
    setSun(x, y, z) {
      offset.x = x; offset.y = y; offset.z = z;
      sun.position.set(sun.target.position.x + x, y, sun.target.position.z + z);
    },
    follow(x, z) {
      sun.position.set(x + offset.x, offset.y, z + offset.z);
      sun.target.position.set(x, 0, z);
      sun.target.updateMatrixWorld();
    },
  };
}
