/**
 * kit3d/materials.ts — the one material set of every three.js gameplay template.
 *
 * Safari's engine keeps built shaders on the player's device and reuses them only when the shader text is the
 * same. So a game never writes its own material: it takes one of these, in this fixed creation order, and
 * changes only uniforms (colour, roughness, metalness, opacity, map). Colour comes from the geometry's vertex
 * colours, so one material draws a whole merged batch; `tint` gives a per-object colour without a new shader.
 *
 * Never set on a material from this set: `flatShading`, `fog`, `alphaTest`, `side` (other than as created),
 * `vertexColors`, a `normalMap` or any other map slot. Each of those writes a different shader.
 */
import {
  BufferAttribute,
  Color,
  DataTexture,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  SRGBColorSpace,
  type BufferGeometry,
  type Texture,
} from "three";

export interface MaterialSet {
  /** Opaque, lit, vertex-coloured. Every solid surface: world, props, vehicles. */
  readonly lit: MeshStandardMaterial;
  /** Opaque, unlit, vertex-coloured. Lamps, road paint, markers that must read in shade. */
  readonly unlit: MeshBasicMaterial;
  /** Unlit, vertex-coloured, blended, two-sided, no depth write. Beacons, smoke, flashes. `opacity` is a uniform. */
  readonly unlitAlpha: MeshBasicMaterial;
  /** Unlit, textured, two-sided. Signs and billboards. Always has a map (a white pixel until art is bound). */
  readonly image: MeshBasicMaterial;
  /** Unlit, vertex-coloured, two-sided, never fogged: the sky dome and the clouds, which haze must not flatten. */
  readonly sky: MeshBasicMaterial;
  /** A copy of `lit` with its own colour, roughness and metalness uniforms: same shader text, own values. */
  tint(hex: number, roughness?: number, metalness?: number): MeshStandardMaterial;
  /** A copy of `unlit` with its own colour uniform. */
  glow(hex: number): MeshBasicMaterial;
  /** A copy of `unlitAlpha` with its own colour and opacity uniforms. */
  haze(hex: number, opacity: number): MeshBasicMaterial;
  /** A copy of `image` showing `map`. */
  picture(map: Texture): MeshBasicMaterial;
  /** An uncached copy of `lit` or `unlit` for an object whose colour changes every frame (a beacon, a marker). */
  own(kind: "lit"): MeshStandardMaterial;
  own(kind: "unlit"): MeshBasicMaterial;
  dispose(): void;
}

/** The order of creation is part of the contract: do not reorder, insert before, or create lazily. */
export function createMaterialSet(): MaterialSet {
  const white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat);
  white.colorSpace = SRGBColorSpace;
  white.needsUpdate = true;
  const lit = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 });
  const unlit = new MeshBasicMaterial({ vertexColors: true });
  const unlitAlpha = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.25, side: DoubleSide, depthWrite: false });
  const image = new MeshBasicMaterial({ map: white, side: DoubleSide });
  const sky = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
  const owned: Array<{ dispose(): void }> = [white, lit, unlit, unlitAlpha, image, sky];
  const tints = new Map<string, MeshStandardMaterial>();
  const glows = new Map<number, MeshBasicMaterial>();
  return {
    lit, unlit, unlitAlpha, image, sky,
    tint(hex, roughness = 0.8, metalness = 0.05) {
      const key = `${hex}|${roughness}|${metalness}`;
      let material = tints.get(key);
      if (!material) {
        material = lit.clone();
        material.color.setHex(hex);
        material.roughness = roughness;
        material.metalness = metalness;
        tints.set(key, material);
        owned.push(material);
      }
      return material;
    },
    glow(hex) {
      let material = glows.get(hex);
      if (!material) {
        material = unlit.clone();
        material.color.setHex(hex);
        glows.set(hex, material);
        owned.push(material);
      }
      return material;
    },
    haze(hex, opacity) {
      const material = unlitAlpha.clone();
      material.color.setHex(hex);
      material.opacity = opacity;
      owned.push(material);
      return material;
    },
    picture(map) {
      const material = image.clone();
      material.map = map;
      owned.push(material);
      return material;
    },
    own(kind: "lit" | "unlit") {
      const material = kind === "lit" ? lit.clone() : unlit.clone();
      owned.push(material);
      return material as MeshStandardMaterial & MeshBasicMaterial;
    },
    dispose() {
      for (const item of owned) item.dispose();
      owned.length = 0;
      tints.clear();
      glows.clear();
    },
  };
}

const scratch = new Color();

/** Every geometry drawn with the set carries a colour attribute. White lets `tint` and `glow` decide the colour. */
export function paintGeometry<T extends BufferGeometry>(geometry: T, hex = 0xffffff): T {
  scratch.setHex(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = scratch.r;
    colors[i * 3 + 1] = scratch.g;
    colors[i * 3 + 2] = scratch.b;
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}
