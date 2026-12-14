// Props that stand on legs or posts: the prop stands on its highest foot and every lower foot gets its leg extended
// down to the drawn ground, so on a slope no foot hangs and none is buried.
import { MeshBuilder, noise, type V3 } from './mesh';
import { Matrix4, type BufferGeometry } from 'three';
import { StaticBatch } from '../kit3d/packs';
import type { SceneryKind, WorldKit } from '../seams/track';

/** Where a prop's legs meet the ground, local X and Z before its scale; null for props on a solid base or one post. */
export function legsOf(kind: SceneryKind): [number, number][] | null {
  const p = kind.params as Record<string, unknown>;
  switch (kind.id) {
    case 'track-billboard': { const x = 0.32 * Number(p.width ?? 12); return [[-x, 0], [x, 0]]; }
    case 'track-marshal-post': return [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    case 'track-camera-tower': return [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]];
    case 'track-flag-row': return [[-4.1, 0], [-2.05, 0], [0, 0], [2.05, 0], [4.1, 0]];
    default: return null;
  }
}

/** Each leg's world foot and ground height, and the height the prop stands at (its highest foot's ground). */
export function standOnLegs(x: number, z: number, yaw: number, size: number, legs: [number, number][], groundAt: (x: number, z: number) => number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  // Local +X is (cos yaw, -sin yaw), local +Z is (sin yaw, cos yaw) for three's rotation.y.
  const feet = legs.map(([u, v]) => { const fx = x + u * size * c + v * size * s, fz = z - u * size * s + v * size * c; return { x: fx, z: fz, ground: groundAt(fx, fz) }; });
  return { y: Math.max(...feet.map(f => f.ground)), feet };
}

/** The fixed structures with a ground footprint. Rows spanning the road use separate abutments. */
const structures = new Set([
  'pit-building', 'grandstand', 'chalet', 'beach-hut', 'camera-tower', 'marshal-post', 'mine-head',
  'observatory', 'lighthouse', 'neon-tower', 'skyline', 'big-wheel', 'tent', 'camp', 'cable-pylon',
  'boardwalk', 'pier-gate', 'bridge-banner', 'rope-bridge', 'rock-arch', 'light-gate', 'holo-ring',
  'neon-arch', 'neon-sign', 'billboard', 'flag-row', 'beach-set',
]);
const twoPiers = new Set(['pier-gate', 'bridge-banner', 'rope-bridge', 'rock-arch', 'light-gate',
  'holo-ring', 'neon-arch', 'cable-pylon', 'neon-sign', 'billboard']);
// Watercraft, airborne scenery and rolling tumbleweeds deliberately have no fixed foundation.
const mobile = new Set(['boat', 'buoy', 'cable-cabin', 'gull-flock', 'sky-traffic', 'dust-devil', 'tumbleweed']);
export interface Footprint { left: number; right: number; back: number; front: number; naturalBase?: V3[] }

/** Read the ground-contact vertices of the same parameterized model that gets baked. This includes asymmetric
 * aprons, decks and model variants without measuring the roof, or duplicating pack dimensions and random seeds. */
export function buildingFootprints(spec: SceneryKind, kit: Pick<WorldKit, 'materials' | 'packs'>): Footprint[] {
  const kind = spec.id.replace(/^track-/, '');
  if (mobile.has(kind) || !kit.packs.has(spec.id)) return [];
  const natural = !structures.has(kind), base: V3[] = [];
  const batch = new StaticBatch();
  kit.packs.bake(batch, spec.id, spec.params, new Matrix4());
  const boxes = new Map<string | number, Footprint>();
  const extend = (key: string | number, x: number, z: number) => {
    const b = boxes.get(key);
    if (!b) boxes.set(key, { left: x, right: x, back: z, front: z });
    else {
      b.left = Math.min(b.left, x); b.right = Math.max(b.right, x);
      b.back = Math.min(b.back, z); b.front = Math.max(b.front, z);
    }
  };
  // Each skyline façade has two vertical edges at each local X. Their Z pair identifies its building.
  const skylineEdges = new Map<number, [number, number]>();
  for (const mesh of batch.build(kit.materials)) {
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0.12) continue;
      const x = pos.getX(i), z = pos.getZ(i);
      if (natural) {
        base.push([x, y, z]);
        extend(0, x, z);
      } else if (kind === 'skyline') {
        const edge = skylineEdges.get(x);
        if (edge) { edge[0] = Math.min(edge[0], z); edge[1] = Math.max(edge[1], z); }
        else skylineEdges.set(x, [z, z]);
      } else if (twoPiers.has(kind)) extend(Math.sign(x), x, z);
      else if (kind === 'boardwalk') {
        const length = Number(spec.params.length ?? 30), spacing = length / Math.ceil(length / 8);
        if (y < -3) extend(Math.sign(x) + '/' + Math.round(z / spacing), x, z);
      } else if (kind === 'chalet' && spec.params.kind === 'skate hut' && z > 2.39) {
        // Only the two timber posts touch ground beneath the projecting skate deck.
        if (y < -1) extend('deck' + Math.sign(x), x, z);
      } else if (kind === 'chalet' && spec.params.kind === 'jump lodge') {
        if (y < -3) extend(Math.round(x) + '/' + Math.sign(z), x, z);
      } else if (kind === 'flag-row' && spec.params.fixture !== 'floodlight') extend(Math.round(x / 3.35), x, z);
      else extend(0, x, z);
    }
    mesh.geometry.dispose();
  }
  for (const [x, [back, front]] of skylineEdges) {
    const key = back + '/' + front;
    extend(key, x, back); extend(key, x, front);
  }
  if (natural && base.length) {
    const bounds = boxes.get(0)!;
    // Irregular rock/earth bases have no vertex at a rectangular envelope's empty corners.
    // Use the nearest actual basal vertex at each corner, choosing the underside at a shared XZ.
    bounds.naturalBase = footprintCorners(bounds).map(([x, z]) => {
      let nearest = base[0], best = Infinity;
      for (const v of base) {
        const d = (v[0] - x) ** 2 + (v[2] - z) ** 2;
        if (d < best || (d === best && v[1] < nearest[1])) { best = d; nearest = v; }
      }
      return nearest;
    });
  }
  return [...boxes.values()];
}

export function footprintCorners(b: Footprint): [number, number][] {
  if (b.naturalBase) return b.naturalBase.map(([x, , z]) => [x, z]);
  return [[b.left, b.back], [b.left, b.front], [b.right, b.front], [b.right, b.back]];
}

/** Draw wide rock and earth formations into the slope with their own basal vertices and colours. */
export function groundNaturalBase(g: BufferGeometry, datum: number, scale: number, heightAt: (x: number, z: number) => number) {
  const p = g.getAttribute('position');
  let changed = false;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > datum + 0.121 * scale) continue;
    const terrain = heightAt(p.getX(i), p.getZ(i));
    if (y > terrain) { p.setY(i, terrain - 0.08); changed = true; }
  }
  if (changed) g.computeVertexNormals();
}

export function wideBase(b: Footprint, scale: number) {
  return Math.max(b.right - b.left, b.front - b.back) * scale >= 4;
}

/** Level sill and retaining walls. Long sides follow the hillside between the surveyed corners, too. */
export function addFoundations(mesh: MeshBuilder, footprints: Footprint[], x: number, z: number, yaw: number,
  scale: number, centre: number, groundAt: (x: number, z: number) => number, stone: V3, cap: V3) {
  const rings = footprints.map(b => {
    const corners = footprintCorners(b), perimeter: [number, number][] = [];
    for (let i = 0; i < 4; i++) {
      const [u, v] = corners[i], [u1, v1] = corners[(i + 1) % 4];
      const n = Math.max(1, Math.ceil(Math.hypot(u1 - u, v1 - v) * scale / 4));
      for (let j = 0; j < n; j++) perimeter.push([u + (u1 - u) * j / n, v + (v1 - v) * j / n]);
    }
    return standOnLegs(x, z, yaw, scale, perimeter, groundAt);
  });
  const sill = Math.max(centre, ...rings.map(r => r.y - 0.25));
  for (const { feet } of rings) {
    const top = sill - 0.012;
    const cx = feet.reduce((n, p) => n + p.x, 0) / feet.length;
    const cz = feet.reduce((n, p) => n + p.z, 0) / feet.length;
    const bottom: V3[] = feet.map(p => [p.x, Math.min(top - 0.08, p.ground - 0.18), p.z]);
    // A slight batter keeps the new retaining faces clear of the vertical faces of existing pack plinths.
    const rim: V3[] = feet.map(p => [p.x + (cx - p.x) * 0.003, top, p.z + (cz - p.z) * 0.003]);
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length;
      // Courses stay level across adjacent panels. Stop each column at its own piece of the slope.
      const depth = top - Math.min(bottom[i][1], bottom[j][1]);
      let upperLeft = rim[i], upperRight = rim[j];
      const vertex = (k: number, drop: number): V3 => {
        const f = Math.min(1, drop / (top - bottom[k][1]));
        return [rim[k][0] + f * (bottom[k][0] - rim[k][0]), Math.max(bottom[k][1], top - drop),
          rim[k][2] + f * (bottom[k][2] - rim[k][2])];
      };
      for (let course = 0; course * 1.15 < depth; course++) {
        const drop = (course + 1) * 1.15;
        const left = drop >= top - bottom[i][1] ? bottom[i] : vertex(i, drop);
        const right = drop >= top - bottom[j][1] ? bottom[j] : vertex(j, drop);
        const tint = 0.85 + 0.28 * noise(i, course, Math.round(x));
        const colour: V3 = stone.map(v => v * tint) as V3;
        mesh.quad(left, right, upperRight, upperLeft, colour);
        upperLeft = left; upperRight = right;
      }
      mesh.tri(rim[i], rim[j], [cx, top, cz], cap);
    }
  }
  return sill;
}
