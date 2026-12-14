/**
 * kit3d/sky.ts — the sky every 3D template draws: a gradient dome and chunky faceted clouds on the set's `sky`
 * material (unlit, vertex-coloured, never fogged, so haze can thicken the distance without flattening the sky).
 * Two draw calls, colours baked into the vertices: a mood changes them by building the sky again.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, SphereGeometry, Vector3, type ColorRepresentation, type Object3D } from "three";
import type { MaterialSet } from "./materials";

export interface SkyColors {
  /** Overhead. */
  top: ColorRepresentation;
  /** A fifth of the way up: the body of the sky. */
  mid: ColorRepresentation;
  /** At and under the horizon: use the fog colour so the far ground meets it without a seam. */
  horizon: ColorRepresentation;
  /** The warm patch around the sun's bearing, low in the sky. */
  glow: ColorRepresentation;
  /** Cloud faces toward the sun, away from it (the underside), and in between. */
  cloudLight: ColorRepresentation;
  cloudShade: ColorRepresentation;
  cloudFlank: ColorRepresentation;
}

export interface SkyOptions {
  /** Radius of the dome in metres: keep it inside the camera's far plane. Clouds scale with it. Default 1900. */
  radius?: number;
  /** How many clouds stand around the horizon. Default 26; 0 for a clear sky. */
  clouds?: number;
  seed?: number;
}

export interface Sky {
  /** Dome and clouds. Keep it centred on the camera (x and z) every frame. */
  readonly object: Group;
  dispose(): void;
}

/** The Golden Hour sky of the Die-cast look: azure overhead, peach haze at the horizon, sunlit clouds. */
export const GOLDEN_HOUR_SKY: SkyColors = {
  top: "#2f7fdc", mid: "#8cc4f2", horizon: "#ffe6cc", glow: "#fff3d6", cloudLight: "#fffaf0", cloudShade: "#b9b4d6", cloudFlank: "#ffd9b8",
};

function seeded(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) + 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Adds the sky to `parent`. `sunDirection` points from the scene toward the sun (any length). */
export function createSky(parent: Object3D, materials: MaterialSet, sunDirection: Vector3, colors: SkyColors, options: SkyOptions = {}): Sky {
  const radius = options.radius ?? 1900, unit = radius / 1900;
  const object = new Group();
  object.name = "kit-sky";
  const top = new Color(colors.top), mid = new Color(colors.mid), low = new Color(colors.horizon), glow = new Color(colors.glow), tone = new Color();

  const dome = new SphereGeometry(radius, 32, 20).toNonIndexed();
  const domeColors: number[] = [];
  const position = dome.attributes.position;
  const sunFlat = new Vector3(sunDirection.x, 0, sunDirection.z).normalize();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / radius, y = position.getY(i) / radius, z = position.getZ(i) / radius;
    const t = Math.max(0, y);
    if (t < 0.18) tone.copy(low).lerp(mid, t / 0.18); else tone.copy(mid).lerp(top, Math.min(1, (t - 0.18) / 0.6) ** 0.8);
    const toward = Math.max(0, x * sunFlat.x + z * sunFlat.z);
    tone.lerp(glow, toward ** 3 * Math.max(0, 1 - t * 2.2) * 0.75);
    if (y < 0) tone.copy(low);
    domeColors.push(tone.r, tone.g, tone.b);
  }
  dome.setAttribute("color", new Float32BufferAttribute(domeColors, 3));
  dome.deleteAttribute("uv");
  const domeMesh = new Mesh(dome, materials.sky);
  domeMesh.frustumCulled = false;
  object.add(domeMesh);
  const geometries: BufferGeometry[] = [dome];

  const count = options.clouds ?? 26;
  if (count > 0) {
    // clumps of flattened faceted balls with a flat base, lit from the sun side
    const random = seeded(options.seed ?? 5);
    const lightSide = new Color(colors.cloudLight), shadeSide = new Color(colors.cloudShade), flank = new Color(colors.cloudFlank);
    const positions: number[] = [], cloudColors: number[] = [];
    const sun = sunDirection.clone().normalize();
    const normal = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), edge = new Vector3();
    const ball = new IcosahedronGeometry(1, 1);
    const source = ball.index ? ball.toNonIndexed() : ball;
    const at = source.attributes.position;
    for (let n = 0; n < count; n++) {
      const bearing = (n / count) * Math.PI * 2 + random() * 0.2, distance = (620 + random() * 700) * unit, height = (170 + random() * 260) * unit, scale = (46 + random() * 60) * unit;
      const cx = Math.cos(bearing) * distance, cz = Math.sin(bearing) * distance;
      const alongX = -Math.sin(bearing), alongZ = Math.cos(bearing);
      const puffs = 4 + Math.floor(random() * 4);
      for (let p = 0; p < puffs; p++) {
        const r = scale * (0.55 + random() * 0.6) * (p === 0 ? 1.25 : 1);
        const ox = (p - (puffs - 1) / 2) * scale * 0.8 + (random() - 0.5) * scale * 0.3, oz = (random() - 0.5) * scale * 0.9, oy = (p % 2) * r * 0.16;
        const corner = (index: number, out: Vector3): Vector3 => {
          const y = Math.max(-0.28, at.getY(index)) * 0.62;
          return out.set(cx + alongX * ox + Math.cos(bearing) * oz + at.getX(index) * r, height + oy + y * r, cz + alongZ * ox + Math.sin(bearing) * oz + at.getZ(index) * r);
        };
        for (let i = 0; i < at.count; i += 3) {
          corner(i, a); corner(i + 1, b); corner(i + 2, c);
          normal.copy(b).sub(a).cross(edge.copy(c).sub(a)).normalize();
          const lit = Math.max(0, normal.dot(sun)), up = normal.y * 0.5 + 0.5;
          tone.copy(shadeSide).lerp(flank, Math.min(1, up * 0.9)).lerp(lightSide, Math.min(1, lit * 0.9 + up * 0.45));
          for (const v of [a, b, c]) { positions.push(v.x, v.y, v.z); cloudColors.push(tone.r, tone.g, tone.b); }
        }
      }
    }
    if (source !== ball) source.dispose();
    ball.dispose();
    const clouds = new BufferGeometry();
    clouds.setAttribute("position", new Float32BufferAttribute(positions, 3));
    clouds.setAttribute("color", new Float32BufferAttribute(cloudColors, 3));
    clouds.computeVertexNormals();
    const cloudMesh = new Mesh(clouds, materials.sky);
    cloudMesh.frustumCulled = false;
    object.add(cloudMesh);
    geometries.push(clouds);
  }
  parent.add(object);
  return {
    object,
    dispose() {
      object.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
    },
  };
}
