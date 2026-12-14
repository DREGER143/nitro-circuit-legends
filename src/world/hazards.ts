// Hazards on the road (the `hazards` switch). `hazardsAt` says where every object is at a race time: pure and the
// same on every client (core calls it for hits; the world draws from it). `createHazardView` draws them: one shared
// geometry per kind, one Mesh per object moved each frame, nothing allocated per frame.
import { Group, Mesh, type BufferGeometry } from 'three';
import type { HazardKind, HazardPoint, Track, TrackHazard, TrackQuery, TrackFrame, WorldKit } from '../seams/track';
import { createTrackQuery, emptyFrame } from './query';
import { MeshBuilder, rgb, type V3 } from './mesh';
import { sponsorRows } from './sponsors';
import { pageMaterial } from './page-materials';

const queries = new WeakMap<Track, { query: TrackQuery; frame: TrackFrame }>();
const tri = (u: number) => { const f = u - Math.floor(u); return f < 0.5 ? f * 2 : 2 - f * 2; };
const frac = (u: number) => u - Math.floor(u);
/** How long a dropped object lies on the road, and how long it falls, seconds. */
const LIE = 1.2, FALL = 1.0, DROP_HEIGHT = 26;

/** Where the objects of `hazards` stand at `raceTime` seconds since the green light (0 and before: their start). Fills
 *  and returns `out`, reusing its entries. */
export function hazardsAt(track: Track, raceTime: number, out: HazardPoint[] = []): HazardPoint[] {
  const list = track.data.hazards ?? [];
  let cached = queries.get(track);
  if (!cached) queries.set(track, (cached = { query: createTrackQuery(track), frame: emptyFrame() }));
  const { query, frame } = cached;
  const t = Math.max(0, raceTime);
  let k = 0;
  for (let h = 0; h < list.length; h++) {
    const z = list[h];
    for (let o = 0; o < z.count; o++, k++) {
      const p = out[k] ?? (out[k] = { hazard: 0, object: 0, x: 0, y: 0, z: 0, radius: 0, active: true, effect: z.effect, distance: 0, offset: 0 });
      place(z, o, t, p);
      p.hazard = h; p.object = o; p.radius = z.radius; p.effect = z.effect;
      query.pointAt(((p.distance % track.lap) + track.lap) % track.lap, p.offset, frame);
      p.x = frame.x; p.z = frame.z; p.y += frame.y;
    }
  }
  out.length = k;
  return out;
}

/** Distance, offset, height above the road and whether it can hit, for object `o` of zone `z` at time `t`. */
function place(z: TrackHazard, o: number, t: number, p: HazardPoint): void {
  const n = z.count, along = n > 1 ? -z.span + (2 * z.span * o) / (n - 1) : 0, cycle = t / z.period + z.phase + o / n;
  p.active = true;
  p.y = z.height;
  switch (z.motion) {
    case 'cross': {
      p.distance = z.distance + along;
      p.offset = z.from + (z.to - z.from) * tri(cycle);
      if (z.kind === 'ball') p.y = z.height + Math.abs(Math.sin(cycle * Math.PI * 3)) * z.height * 1.4;
      break;
    }
    case 'still': {
      // A slalom of cones: alternate sides along the zone.
      p.distance = z.distance + along;
      p.offset = (o % 2 ? z.to : z.from) * 0.55;
      break;
    }
    case 'patrol': {
      p.distance = z.distance + z.span * Math.sin(cycle * Math.PI * 2);
      p.offset = z.from + (z.to - z.from) * (0.5 + 0.5 * Math.sin(cycle * Math.PI * 2 * 0.61 + o * 2.1));
      p.y = z.height + 0.25 * Math.sin(t * 3 + o);
      break;
    }
    case 'gate': {
      // A beam across the road made of `count` segments, all on together for the first half of each period.
      p.distance = z.distance;
      p.offset = n > 1 ? z.from + ((z.to - z.from) * o) / (n - 1) : 0;
      p.active = frac(t / z.period + z.phase) < 0.5;
      break;
    }
    case 'drop': {
      const u = frac(cycle) * z.period, land = z.period - LIE;
      p.distance = z.distance + along;
      p.offset = z.from + (z.to - z.from) * ((o * 0.618 + 0.3) % 1);
      if (u < land - FALL) { p.active = false; p.y = DROP_HEIGHT * 4; }
      else if (u < land) { const f = (land - u) / FALL; p.y = z.height + DROP_HEIGHT * f * f; p.active = f < 0.4 / FALL; }
      else p.y = z.height;
      break;
    }
  }
}

// ---- drawing --------------------------------------------------------------------------------------------------------

/** A low-poly body for each kind, centred on its centre, unit size at the hazard's radius. */
function body(kind: HazardKind): { lit: BufferGeometry | null; glow: BufferGeometry | null } {
  const m = new MeshBuilder(), g = new MeshBuilder();
  const ring = (cy: number, radius: number, sides: number, colour: V3, top: number, out: MeshBuilder = m) => {
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
      const p = (a: number, y: number, rr: number): V3 => [Math.sin(a) * rr, y, Math.cos(a) * rr];
      out.quad(p(a0, cy, radius), p(a1, cy, radius), p(a1, cy + top, radius), p(a0, cy + top, radius), colour);
      out.tri(p(a0, cy + top, radius), p(a1, cy + top, radius), [0, cy + top, 0], colour);
      out.tri(p(a1, cy, radius), p(a0, cy, radius), [0, cy, 0], colour);
    }
  };
  const ball = (radius: number, colours: V3[], out: MeshBuilder = m, cy = 0) => {
    // An octahedron split once: 32 faces, colour bands by latitude.
    const v: V3[] = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
    const faces = [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]];
    const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
    const midp = (a: V3, b: V3): V3 => norm([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
    const at = (a: V3): V3 => [a[0] * radius, a[1] * radius + cy, a[2] * radius];
    for (const [i, j, k] of faces) {
      const a = v[i], b = v[j], c = v[k], ab = midp(a, b), bc = midp(b, c), ca = midp(c, a);
      for (const [p, q, w] of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]] as V3[][]) {
        const yy = (p[1] + q[1] + w[1]) / 3, colour = colours[Math.min(colours.length - 1, Math.floor(((yy + 1) / 2) * colours.length))];
        out.tri(at(p), at(q), at(w), colour);
      }
    }
  };
  switch (kind) {
    case 'tyre': {
      // A tyre standing on its tread, rolling about its axle (local X).
      const sides = 14, black = rgb(0x1d1d22), wall = rgb(0xffc21a), hub = rgb(0xf4f4f4);
      for (let k = 0; k < sides; k++) {
        const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
        const p = (a: number, x: number, rr: number): V3 => [x, Math.cos(a) * rr, Math.sin(a) * rr];
        m.quad(p(a0, -0.45, 1), p(a1, -0.45, 1), p(a1, 0.45, 1), p(a0, 0.45, 1), black);
        for (const x of [-0.45, 0.45]) {
          const s = x > 0 ? 1 : -1;
          const outer = [p(a0, x, 1), p(a1, x, 1)], inner = [p(a0, x, 0.5), p(a1, x, 0.5)];
          if (s < 0) { m.quad(outer[0], inner[0], inner[1], outer[1], wall); m.tri(inner[0], [x, 0, 0], inner[1], hub); }
          else { m.quad(outer[1], inner[1], inner[0], outer[0], wall); m.tri(inner[1], [x, 0, 0], inner[0], hub); }
        }
      }
      break;
    }
    case 'cone': ring(-1, 0.75, 8, rgb(0xff6a1a), 0.35), ring(-0.65, 0.5, 8, rgb(0xf4f4f4), 0.45), ring(-0.2, 0.32, 8, rgb(0xff6a1a), 1.1); break;
    case 'crab': {
      const shell = rgb(0xe0452c), dark = rgb(0x9c2a1a);
      m.box(0, -0.5, 0, 1, 0, 1.6, 1.1, 0.75, shell, rgb(0xf06a48));
      for (const sx of [-1, 1]) {
        for (const z of [-0.35, 0.05, 0.4]) m.box(sx * 1.0, -0.9, z, 1, 0, 0.7, 0.14, 0.5, dark);
        m.box(sx * 0.55, -0.1, 0.75, 0, 1, 0.5, 0.45, 0.35, shell);
        m.box(sx * 0.25, 0.2, 0.4, 0, 1, 0.12, 0.12, 0.3, rgb(0x111111));
      }
      break;
    }
    case 'ball': ball(1, [rgb(0xffffff), rgb(0xf2c531), rgb(0x2f8fe0), rgb(0xe8473d), rgb(0xffffff)]); break;
    case 'boulder': {
      ball(1, [rgb(0x8c5a3c), rgb(0xa86c47), rgb(0x9a6242), rgb(0x7a4c33)]);
      break;
    }
    case 'tumbleweed': {
      const twig = rgb(0xb08a52), dry = rgb(0x8c6a3b);
      ball(0.78, [rgb(0x9a7646), rgb(0x86643a), rgb(0xa8834f)]);
      for (let k = 0; k < 9; k++) {
        const a = k * 2.399, b = k * 1.31;
        const axis: V3 = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
        const side: V3 = [-axis[2], 0, axis[0]], l = Math.hypot(side[0], side[2]) || 1;
        const sx = side[0] / l * 0.12, sz = side[2] / l * 0.12;
        const p0: V3 = [-axis[0], -axis[1], -axis[2]], p1: V3 = [axis[0], axis[1], axis[2]];
        m.quad([p0[0] - sx, p0[1], p0[2] - sz], [p0[0] + sx, p0[1], p0[2] + sz], [p1[0] + sx, p1[1], p1[2] + sz], [p1[0] - sx, p1[1], p1[2] - sz], k % 2 ? twig : dry);
        m.quad([p1[0] - sx, p1[1], p1[2] - sz], [p1[0] + sx, p1[1], p1[2] + sz], [p0[0] + sx, p0[1], p0[2] + sz], [p0[0] - sx, p0[1], p0[2] - sz], k % 2 ? twig : dry);
      }
      break;
    }
    case 'drone': {
      // A bright hull with glowing rotor rings and an eye, readable against the night.
      const shell = rgb(0xc9d3f2), arm = rgb(0x5a6488);
      m.box(0, -0.3, 0, 1, 0, 1.1, 1.1, 0.55, shell, rgb(0xe6ecff));
      for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        m.box(ax * 0.6, 0.0, az * 0.6, ax * az > 0 ? 0.707 : -0.707, 0.707, 0.9, 0.14, 0.1, arm);
        g.box(ax * 0.95, 0.08, az * 0.95, 1, 0, 0.75, 0.75, 0.06, rgb(0xffb02e));
      }
      g.box(0, -0.36, 0.56, 1, 0, 0.7, 0.08, 0.26, rgb(0xff2a1a));
      g.box(0, -0.42, 0, 1, 0, 0.9, 0.9, 0.04, rgb(0xffe08a));
      break;
    }
    case 'gate': {
      // One segment of the beam: a glowing bar (drawn unlit), shown only while the gate is on.
      g.box(0, -0.12, 0, 1, 0, 2.2, 0.25, 0.24, rgb(0xff3cc8));
      g.box(0, -0.7, 0, 1, 0, 2.2, 0.15, 0.12, rgb(0x3cf0ff));
      break;
    }
    // Snow and ice in deeper blues with a red band, so they stand out on white snow.
    case 'snowball': ball(1, [rgb(0x8fb4d6), rgb(0xd23a3a), rgb(0xb9d1e8), rgb(0xe8f0f8)]); break;
    case 'ice': m.box(0, -1, 0, 1, 0, 1.8, 1.4, 1.6, rgb(0x3a9fd6), rgb(0xbfe8ff)); m.box(0, -0.35, 0, 1, 0, 1.84, 1.44, 0.22, rgb(0xd23a3a)); break;
    // Glowing (unlit) so they read in the volcano's night: a molten core banded with darker crust.
    case 'lava-bomb': ball(1, [rgb(0xffd25a), rgb(0xff7a1a), rgb(0xb8320e), rgb(0xff7a1a), rgb(0xffd25a)], g); ball(0.9, [rgb(0x2a1a16)]); break;
    case 'magma': ball(1, [rgb(0x7a1c0c), rgb(0xff6a1a), rgb(0x9a2810), rgb(0xffa02e), rgb(0x7a1c0c)], g); ball(0.9, [rgb(0x2a1612)]); break;
  }
  return { lit: m.build(), glow: g.build() };
}

/** A pool of light with a bright rim, visible around the drone even at chase-camera height. */
function droneSpot(night: boolean) {
  const mesh = new MeshBuilder();
  const centre = rgb(night ? 0x9ffaff : 0x161924);
  const inner = rgb(night ? 0x357aa5 : 0x222431), rim = rgb(night ? 0x63fff9 : 0x292a32);
  const fringe = rgb(night ? 0x865199 : 0x494851);
  const point = (i: number, radius: number): V3 => {
    const a = i * Math.PI / 10;
    return [1.95 * radius * Math.sin(a), 0, 1.65 * radius * Math.cos(a)];
  };
  for (let i = 0; i < 20; i++) {
    const a = point(i, 0.70), b = point(i + 1, 0.70);
    const c = point(i, 0.86), d = point(i + 1, 0.86);
    mesh.triBlend([0, 0, 0], a, b, centre, inner, inner);
    mesh.quadBlend(a, c, d, b, inner, rim, rim, inner);
    mesh.quadBlend(c, point(i, 1), point(i + 1, 1), d, rim, fringe, fringe, rim);
  }
  return mesh.build()!;
}

export interface HazardView {
  readonly root: Group;
  readonly triangles: number;
  readonly drawCalls: number;
  setRaceTime(seconds: number): void;
  /** Hides any object within its radius plus 2.5 m of the camera (it would fill the view or cover the player). */
  setCamera(x: number, y: number, z: number): void;
  setVisible(on: boolean): void;
  dispose(): void;
}

/** Draws the track's hazards. Gate posts and drop marks are static; everything else moves with `setRaceTime`. */
export function createHazardView(track: Track, kit: WorldKit, groundAt?: (x: number, z: number) => number): HazardView {
  const root = new Group();
  root.name = 'hazards';
  const list = track.data.hazards ?? [];
  const owned: BufferGeometry[] = [];
  const bodies = new Map<HazardKind, { lit: BufferGeometry | null; glow: BufferGeometry | null }>();
  const night = track.data.environment === 'neon' || track.data.environment === 'volcano' || track.data.time === 'night';
  const spotGeometry = list.some(z => z.kind === 'drone') ? droneSpot(night) : null;
  const spotMaterial = spotGeometry ? pageMaterial(kit.materials, 'drone-road-light', () => kit.materials.unlitAlpha.clone()) : null;
  if (spotGeometry) owned.push(spotGeometry);
  if (spotMaterial) spotMaterial.opacity = night ? 0.82 : 0.56;
  const objects: { lit: Mesh | null; glow: Mesh | null; marker: Mesh | null; zone: TrackHazard; size: number }[] = [];
  let triangles = 0, drawCalls = 0;
  const count = (g: BufferGeometry | null) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);
  for (const zone of list) {
    let shape = bodies.get(zone.kind);
    if (!shape) { shape = body(zone.kind); bodies.set(zone.kind, shape); if (shape.lit) owned.push(shape.lit); if (shape.glow) owned.push(shape.glow); }
    for (let o = 0; o < zone.count; o++) {
      const lit = shape.lit ? new Mesh(shape.lit, kit.materials.lit) : null;
      const glow = shape.glow ? new Mesh(shape.glow, kit.materials.unlit) : null;
      const marker = zone.kind === 'drone' && spotGeometry && spotMaterial ? new Mesh(spotGeometry, spotMaterial) : null;
      if (marker) { marker.name = 'drone-road-light'; marker.matrixAutoUpdate = false; }
      for (const mesh of [lit, glow, marker]) if (mesh) { mesh.castShadow = mesh === lit; root.add(mesh); drawCalls++; }
      triangles += count(shape.lit) + count(shape.glow) + count(marker?.geometry ?? null);
      objects.push({ lit, glow, marker, zone, size: zone.kind === 'gate' ? 1 : zone.radius });
    }
  }
  // Static furniture: gate posts at both road edges, warning marks under drop spots.
  const furniture = new MeshBuilder(), glowFurniture = new MeshBuilder();
  const query = createTrackQuery(track), f = emptyFrame();
  for (const zone of list) {
    if (zone.motion === 'gate') {
      for (const side of [-1, 1]) {
        query.pointAt(zone.distance, side * (Math.abs(zone.to) + 1.1), f);
        furniture.box(f.x, f.y, f.z, f.forwardX, f.forwardZ, 0.6, 0.6, 2.4, rgb(0x1a1d30), rgb(0x2a2f4a));
        glowFurniture.box(f.x, f.y + 0.4, f.z, f.forwardX, f.forwardZ, 0.64, 0.64, 0.12, rgb(0x3cf0ff));
        glowFurniture.box(f.x, f.y + 2.0, f.z, f.forwardX, f.forwardZ, 0.64, 0.64, 0.12, rgb(0xff3cc8));
      }
    }
  }
  // Every zone reads from far: a striped band across the road at its start and end, and a yellow warning diamond on a
  // post at both edges 45 m (class-scaled) before it. At night the band and the diamond glow.
  const sponsors = sponsorRows(track.data.scenery).map(r => { const p = query.locate(r[1], r[2]); return { d: p.distance, side: p.offset > 0 ? 1 : -1 }; });
  for (const zone of list) {
    const marks = night ? glowFurniture : furniture;
    const s = Math.sqrt(track.data.carClass === 'kart' ? 1 : track.data.carClass === 'regular' ? 1.45 : 1.8);
    for (const at of [zone.distance - zone.span - 4, zone.distance + zone.span + 4]) {
      const d = ((at % track.lap) + track.lap) % track.lap, k = Math.round(d / track.step) % track.count, hw = track.halfWidth[k];
      const pieces = 8;
      for (let q = 0; q < pieces; q++) {
        const o0 = -hw + (2 * hw * q) / pieces, o1 = -hw + (2 * hw * (q + 1)) / pieces;
        const p = (dd: number, o: number): V3 => { query.pointAt(((dd % track.lap) + track.lap) % track.lap, o, f); return [f.x, f.y + 0.035, f.z]; };
        const colour = q % 2 ? rgb(0x15161a) : rgb(0xffc21a);
        marks.quad(p(d - 0.9, o0), p(d - 0.9, o1), p(d + 0.9, o1), p(d + 0.9, o0), colour);
        marks.quad(p(d + 0.9, o0), p(d + 0.9, o1), p(d - 0.9, o1), p(d - 0.9, o0), colour);
      }
    }
    const before = ((zone.distance - zone.span - 45 * s) % track.lap + track.lap) % track.lap;
    const k = Math.round(before / track.step) % track.count;
    for (const side of [-1, 1]) {
      // Never in front of a sponsor board on this side (it would hide the creator's billboard).
      if (sponsors.some(sp => sp.side === side && ((sp.d - before) % track.lap + track.lap) % track.lap < 70 * s)) continue;
      const wall = side > 0 ? track.wallRight[k] : track.wallLeft[k];
      query.pointAt(before, side * (wall + 1.2), f);
      const cx = f.x, cy = f.y, cz = f.z, rx = f.rightX, rz = f.rightZ, fx = f.forwardX, fz = f.forwardZ;
      // The post reaches the drawn ground even where it falls away beyond the wall.
      const foot = Math.min(cy, groundAt ? groundAt(cx, cz) : cy) - 0.3;
      furniture.box(cx, foot, cz, fx, fz, 0.16, 0.16, cy + 2.4 * s - foot, rgb(0x3a3d44));
      // The diamond faces the oncoming cars (-forward), its centre 2.6 m up, 1.6 m across (class-scaled).
      const c: V3 = [cx - fx * 0.12, cy + 2.6 * s, cz - fz * 0.12], h = 0.85 * s;
      const top: V3 = [c[0], c[1] + h, c[2]], bottom: V3 = [c[0], c[1] - h, c[2]], left: V3 = [c[0] - rx * h, c[1], c[2] - rz * h], right: V3 = [c[0] + rx * h, c[1], c[2] + rz * h];
      const panel = night ? glowFurniture : furniture;
      panel.quad(left, bottom, right, top, rgb(0xffc21a));
      panel.quad(top, right, bottom, left, rgb(0xffc21a));
      // A black "!" on it: a bar and a dot, a hair in front.
      const at = (u: number, v: number, w: number): V3 => [c[0] + rx * u - fx * w, c[1] + v, c[2] + rz * u - fz * w];
      const bar = (u0: number, v0: number, u1: number, v1: number) => {
        const a = at(u0, v0, 0.03), b = at(u1, v0, 0.03), cc = at(u1, v1, 0.03), dd = at(u0, v1, 0.03);
        panel.quad(a, b, cc, dd, rgb(0x15161a)); panel.quad(dd, cc, b, a, rgb(0x15161a));
      };
      bar(-0.09 * s, -0.05 * s, 0.09 * s, 0.5 * s);
      bar(-0.09 * s, -0.42 * s, 0.09 * s, -0.24 * s);
    }
  }
  // Where a bomb will land: a glowing ring on the road, so the spot reads from far before anything falls.
  const spot: HazardPoint = { hazard: 0, object: 0, x: 0, y: 0, z: 0, radius: 0, active: true, effect: 'spin', distance: 0, offset: 0 };
  for (const zone of list) {
    if (zone.motion !== 'drop') continue;
    for (let o = 0; o < zone.count; o++) {
      place(zone, o, 0, spot);
      const r0 = zone.radius * 1.3, r1 = zone.radius * 1.6, sides = 12;
      for (let k = 0; k < sides; k++) {
        const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
        const at = (a: number, rr: number): V3 => {
          query.pointAt(((spot.distance + Math.cos(a) * rr) % track.lap + track.lap) % track.lap, spot.offset + Math.sin(a) * rr, f);
          return [f.x, f.y + 0.05, f.z];
        };
        const colour = k % 2 ? rgb(0xff7a1a) : rgb(0xffc23a), q = [at(a0, r0), at(a1, r0), at(a1, r1), at(a0, r1)];
        glowFurniture.quad(q[0], q[1], q[2], q[3], colour);
        glowFurniture.quad(q[3], q[2], q[1], q[0], colour);
      }
    }
  }
  const furnitureGeometry = furniture.build(), glowGeometry = glowFurniture.build();
  for (const [g, material] of [[furnitureGeometry, kit.materials.lit], [glowGeometry, kit.materials.unlit]] as const) {
    if (!g) continue;
    const mesh = new Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    owned.push(g);
    drawCalls++;
    triangles += count(g);
  }
  kit.scene.add(root);
  const points: HazardPoint[] = [];
  const camera = [Infinity, Infinity, Infinity];
  const ahead = emptyFrame(), behind = emptyFrame();
  let lastTime = -1;
  const setRaceTime = (seconds: number) => {
    if (seconds === lastTime || !objects.length) return;
    lastTime = seconds;
    hazardsAt(track, seconds, points);
    const t = Math.max(0, seconds);
    for (let k = 0; k < objects.length && k < points.length; k++) {
      const { lit, glow, marker, zone, size } = objects[k], p = points[k];
      query.pointAt(((p.distance % track.lap) + track.lap) % track.lap, p.offset, f);
      if (marker) {
        // Local +X points across the bank, +Z uphill/downhill along the road. Sample the same
        // road layer as the drone so a bridge crossing never snaps the light to the terrain below.
        query.pointAt(p.distance + size, p.offset, ahead);
        query.pointAt(p.distance - size, p.offset, behind);
        marker.matrix.set(
          -size * f.rightX, 0, (ahead.x - behind.x) / 2, p.x,
          size * Math.tan(f.bank), 1, (ahead.y - behind.y) / 2, f.y + 0.075,
          -size * f.rightZ, 0, (ahead.z - behind.z) / 2, p.z,
          0, 0, 0, 1);
        marker.matrixWorldNeedsUpdate = true;
      }
      const yaw = Math.atan2(f.forwardX, f.forwardZ);
      const visible = zone.motion === 'gate' ? p.active : zone.motion === 'drop' ? p.y < 60 : true;
      for (const mesh of [lit, glow]) {
        if (!mesh) continue;
        mesh.visible = visible;
        mesh.position.set(p.x, p.y, p.z);
        mesh.scale.setScalar(size);
        // Rolling things turn about the road's forward axis as they cross; drones and crabs face along the road.
        if (zone.motion === 'cross' && (zone.kind === 'tyre' || zone.kind === 'boulder' || zone.kind === 'tumbleweed' || zone.kind === 'snowball' || zone.kind === 'magma' || zone.kind === 'ball')) {
          mesh.rotation.set(0, yaw + Math.PI / 2, 0);
          mesh.rotateX(p.offset / Math.max(0.3, zone.radius));
        } else if (zone.kind === 'crab') mesh.rotation.set(0, yaw + Math.PI / 2 + 0.25 * Math.sin(t * 9 + k), 0);
        else if (zone.kind === 'drone') mesh.rotation.set(0.12 * Math.sin(t * 2 + k), yaw + 0.4 * Math.sin(t * 0.7 + k), 0);
        else mesh.rotation.set(0, yaw, 0);
      }
    }
    if (Number.isFinite(camera[0])) setCamera(camera[0], camera[1], camera[2]);
  };
  setRaceTime(0);
  const setCamera = (cx: number, cy: number, cz: number) => {
    camera[0] = cx; camera[1] = cy; camera[2] = cz;
    for (let k = 0; k < objects.length && k < points.length; k++) {
      const p = points[k], near = Math.hypot(p.x - cx, p.y - cy, p.z - cz) < objects[k].zone.radius + 2.5;
      const { lit, glow, zone } = objects[k];
      const shown = zone.motion === 'gate' ? p.active : zone.motion === 'drop' ? p.y < 60 : true;
      if (lit) lit.visible = shown && !near;
      if (glow) glow.visible = shown && !near;
    }
  };
  return {
    root, triangles, drawCalls, setRaceTime, setCamera,
    setVisible(on) { root.visible = on; },
    dispose() {
      root.removeFromParent();
      for (const g of owned) g.dispose();
    },
  };
}

