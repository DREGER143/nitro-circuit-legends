// The road and everything built along it from the track's patches: asphalt with a rubbered racing line, edge lines,
// the start/finish chequer and grid boxes, kerbs, verges and gravel traps, and the barriers (armco, jersey blocks,
// pit wall, tyre walls). One geometry per run of samples, so the camera and the shadow map cull what they cannot see.
import type { BufferGeometry } from 'three';
import type { Track, TrackQuery } from '../seams/track';
import type { Look } from './looks';
import { MeshBuilder, mixRgb, noise, rgb, type V3 } from './mesh';
import { KERB_TOP, VERGE_DROP } from './query';
import { shoreOf } from './coast';
import { sponsorRows } from './sponsors';

const ROAD_LIFT = 0;
// Layers sit far enough apart that a 24-bit depth buffer keeps them apart 300 m away with a 0.1 m near plane.
const VERGE_Y = -VERGE_DROP;
const PAINT_Y = 0.025;

export interface RoadParts {
  /** Lit geometry per run of samples. */
  chunks: BufferGeometry[];
  /** Unlit geometry (neon strips) per run of samples: drawn with the unlit material, never shaded. */
  glow: BufferGeometry[];
  triangles: number;
}

export function buildRoad(track: Track, query: TrackQuery, look: Look, scale: number, chunkSamples = 48, groundAt?: (x: number, z: number) => number): RoadParts {
  const { count: n, x, z, y, bank, halfWidth, wallLeft, wallRight, rightX, rightZ, kerbLeft, kerbRight, step, lap } = track;
  const data = track.data;
  const at = (i: number, o: number, h = 0): V3 => {
    const k = i % n;
    return [x[k] + o * rightX[k], y[k] - o * Math.tan(bank[k]) + h, z[k] + o * rightZ[k]];
  };
  /** A point inside patch i at fraction t. */
  const mid = (i: number, t: number, o: number, h = 0): V3 => {
    const a = at(i, o, h), b = at(i + 1, o, h);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const asphalt = rgb(look.asphalt), rubber = rgb(look.asphaltDark), paint = rgb(look.paint);
  const kerbA = rgb(look.kerb[0]), kerbB = rgb(look.kerb[1]);
  const verge = rgb(look.verge), vergeAlt = rgb(look.vergeAlt), gravel = rgb(look.gravel);
  const lineW = 0.3 * Math.sqrt(scale), lineIn = 0.14;
  const startZone = (d: number) => d > lap - 62 * scale || d < 42 * scale;
  // Along a jump's run-up and landing the barriers stand tall enough that a car in the air cannot clear them.
  const landing = LANDING[data.carClass] * ({ gentle: 1, rolling: 1.7, wild: 1.25 } as const)[data.elevation ?? 'gentle'];
  tallTop = Math.max(2.4, ...data.ramps.map(r => r.height + 1.6));
  const jumpZone = (d: number) => data.ramps.some(r => d >= r.distance - 15 && d <= r.distance + r.length + landing);
  place = data.environment;
  let widestWall = 0;
  for (let k = 0; k < n; k++) widestWall = Math.max(widestWall, wallLeft[k], wallRight[k]);
  const shore = data.environment === 'coast' ? shoreOf(x, z, widestWall, data.seed) : null;
  const crossings = data.crossings ?? [];
  const x0 = (i: number) => x[i], z0 = (i: number) => z[i];
  const within = (d: number, span: { from: number; to: number }) => ((d - span.from) % lap + lap) % lap <= ((span.to - span.from) % lap + lap) % lap;
  const onDeck = (d: number) => crossings.some(x => within(d, x.upper));
  // Sponsor boards (where a creator's billboard shows): nothing tall stands in front of one on its side.
  const sponsors = sponsorRows(data.scenery).map(r => { const p = query.locate(r[1], r[2]); return { d: p.distance, side: p.offset > 0 ? 1 : -1 }; });
  const sponsorAhead = (d: number, side: number) => sponsors.some(sp => sp.side === side && ((sp.d - d) % lap + lap) % lap < 70 * scale);
  const styleAt = (i: number, side: number): Style => {
    const d = i * step, k = i % n;
    if (onDeck(d)) return 'deck';
    // Beside a jump the fence stands tall, except within 70 m before a sponsor board on this side: there it stays low so
    // the board (and a creator's billboard on it) reads over it.
    if (jumpZone(d)) return sponsorAhead(d, side) ? 'low' : 'tall';
    if (startZone(d)) return 'concrete';
    // On an island every wall stays low with a railing (tyre walls at the tightest corners aside), so the sea shows
    // over it from the road wherever it is.
    if (shore) {
      const kerb = side > 0 ? kerbRight[k] : kerbLeft[k], wall = side > 0 ? wallRight[k] : wallLeft[k];
      const deep = wall - (halfWidth[k] + kerb) > 6 * scale;
      return deep && side === outsideOf(track, k) && tightness(track, k) >= 1 / (4 * halfWidth[k]) ? 'tyres' : 'seawall';
    }
    const kerb = side > 0 ? kerbRight[k] : kerbLeft[k], wall = side > 0 ? wallRight[k] : wallLeft[k];
    const deep = wall - (halfWidth[k] + kerb) > 6 * scale;
    const inside = outsideOf(track, k) === -side;
    // The inside wall of a tight corner stays low, so the apex shows over it at the moment to steer (a 1 m wall hid a
    // hairpin's apex from the chase camera).
    if (inside && tightness(track, k) >= 1 / (60 * scale)) return 'low';
    return deep && side === outsideOf(track, k) && tightness(track, k) >= 1 / (5 * halfWidth[k]) ? 'tyres' : look.barrier;
  };
  const chunks: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  // Unlit strips (neon) for the whole track in one geometry: one draw call, never in the shadow pass.
  const glowMesh = new MeshBuilder();
  let triangles = 0;

  for (let a = 0; a < n; a += chunkSamples) {
    const m = new MeshBuilder();
    glowBuilder = glowMesh;
    const b = Math.min(n, a + chunkSamples);
    for (let i = a; i < b; i++) {
      const j = i + 1;
      const d = i * step;
      const hw = halfWidth[i], hw2 = halfWidth[j % n];
      // Asphalt columns between the edge lines, each quad its own shade; darker where the racing line runs.
      const inner = hw - lineW - lineIn;
      const cols = Math.max(4, Math.round((2 * inner) / (2.2 * scale)));
      // Asphalt: a smooth darker band where the racing line runs, faint wear patches, colours blended across faces.
      const shadeAt = (k: number, o: number): V3 => {
        const near = Math.max(0, 1 - Math.abs(o - data.line.offset[k % n]) / (2.4 * scale));
        let shade = 0.975 + 0.04 * noise(k >> 2, Math.round(o * 0.7));
        if (noise(k >> 3, Math.round(o / 3), 7) > 0.9) shade *= 0.94;
        return mixRgb(asphalt, rubber, near * near * 0.5).map(v => v * shade) as V3;
      };
      for (let c = 0; c < cols; c++) {
        const o0 = -inner + (2 * inner * c) / cols, o1 = -inner + (2 * inner * (c + 1)) / cols;
        const k0 = (o0 / hw) * hw2, k1 = (o1 / hw) * hw2;
        m.quadBlend(at(i, o0, ROAD_LIFT), at(i, o1, ROAD_LIFT), at(j, k1, ROAD_LIFT), at(j, k0, ROAD_LIFT),
          shadeAt(i, o0), shadeAt(i, o1), shadeAt(j, k1), shadeAt(j, k0));
      }
      // Edge lines and the strip of asphalt outside them.
      for (const side of [-1, 1]) {
        const s0 = side * inner, s1 = side * (inner + lineW), s2 = side * hw;
        const t0 = side * (hw2 - lineW - lineIn), t1 = side * (hw2 - lineIn), t2 = side * hw2;
        const ord = (p: V3, q: V3, r: V3, u: V3) => (side > 0 ? m.quad(p, q, r, u, paint) : m.quad(q, p, u, r, paint));
        ord(at(i, s0, PAINT_Y * 0), at(i, s1, 0), at(j, t1, 0), at(j, t0, 0));
        const edge = mixRgb(asphalt, rubber, 0.15);
        if (side > 0) m.quad(at(i, s1), at(i, s2), at(j, t2), at(j, t1), edge);
        else m.quad(at(i, s2), at(i, s1), at(j, t1), at(j, t2), edge);
      }
      // Kerbs (raised, striped every half patch) or a small step down to the verge.
      for (const side of [-1, 1]) {
        const kerb = side > 0 ? kerbRight[i] : kerbLeft[i];
        const kerbNext = side > 0 ? kerbRight[j % n] : kerbLeft[j % n];
        const edgeA = side * hw, edgeB = side * hw2;
        if (kerb > 0 && kerbNext > 0) {
          for (let h = 0; h < 2; h++) {
            const t0 = h / 2, t1 = (h + 1) / 2;
            const colour = (2 * i + h) % 2 ? kerbA : kerbB;
            const p0 = mid(i, t0, edgeA + (edgeB - edgeA) * t0), p1 = mid(i, t0, side * (Math.abs(edgeA) + kerb), KERB_TOP);
            const q0 = mid(i, t1, edgeA + (edgeB - edgeA) * t1), q1 = mid(i, t1, side * (Math.abs(edgeA) + kerb), KERB_TOP);
            const lo0 = mid(i, t0, side * (Math.abs(edgeA) + kerb), VERGE_Y), lo1 = mid(i, t1, side * (Math.abs(edgeA) + kerb), VERGE_Y);
            if (side > 0) { m.quad(p0, p1, q1, q0, colour); m.quad(p1, lo0, lo1, q1, colour.map(v => v * 0.7) as V3); }
            else { m.quad(p1, p0, q0, q1, colour); m.quad(lo0, p1, q1, lo1, colour.map(v => v * 0.7) as V3); }
          }
        } else {
          const lo = side > 0
            ? [at(i, edgeA), at(i, edgeA, VERGE_Y), at(j, edgeB, VERGE_Y), at(j, edgeB)]
            : [at(i, edgeA, VERGE_Y), at(i, edgeA), at(j, edgeB), at(j, edgeB, VERGE_Y)];
          m.quad(lo[0], lo[1], lo[2], lo[3], mixRgb(asphalt, rubber, 0.5));
        }
      }
      // Verges from the kerb to just behind the barrier; a gravel trap where the run-off is deep.
      for (const side of [-1, 1]) {
        const kerb = side > 0 ? kerbRight[i] : kerbLeft[i], kerb2 = side > 0 ? kerbRight[j % n] : kerbLeft[j % n];
        const wall = side > 0 ? wallRight[i] : wallLeft[i], wall2 = side > 0 ? wallRight[j % n] : wallLeft[j % n];
        const from = hw + (kerb > 0 && kerb2 > 0 ? kerb : 0), from2 = hw2 + (kerb > 0 && kerb2 > 0 ? kerb2 : 0);
        const deck = onDeck(d) || onDeck(d + step);
        const deep = wall - from > 6 * scale && !startZone(d) && !deck;
        const edge = deck ? 0.45 : 2.2;
        const bands: [number, number, number, number, V3][] = [];
        const tone = noise(i >> 2, side) > 0.5 ? verge : vergeAlt;
        if (deep) {
          const g0 = from + 1.2 * scale, g1 = wall - 0.5, h0 = from2 + 1.2 * scale, h1 = wall2 - 0.5;
          bands.push([from, g0, from2, h0, tone], [g0, g1, h0, h1, gravel.map(v => v * (0.95 + 0.08 * noise(i, side, 3))) as V3], [g1, wall + edge, h1, wall2 + edge, tone]);
        } else bands.push([from, wall + edge, from2, wall2 + edge, deck ? rgb(look.pitWall[0], 0.8) : tone]);
        for (const [u0, u1, v0, v1, colour] of bands) {
          if (side > 0) m.quad(at(i, u0, VERGE_Y), at(i, u1, VERGE_Y), at(j, v1, VERGE_Y), at(j, v0, VERGE_Y), colour);
          else m.quad(at(i, -u1, VERGE_Y), at(i, -u0, VERGE_Y), at(j, -v0, VERGE_Y), at(j, -v1, VERGE_Y), colour);
        }
        // A skirt sloping down from the verge's outer edge: the ground meets it whatever the road's height and bank.
        // On a bridge deck: the deck's edge face and, once per sample, its underside instead.
        if (deck) {
          const [fascia, under] = deckColours(look);
          const u = wall + 0.45, v = wall2 + 0.45;
          if (side > 0) m.quad(at(i, u, VERGE_Y), at(i, u, VERGE_Y - 1.1), at(j, v, VERGE_Y - 1.1), at(j, v, VERGE_Y), fascia);
          else m.quad(at(i, -u, VERGE_Y - 1.1), at(i, -u, VERGE_Y), at(j, -v, VERGE_Y), at(j, -v, VERGE_Y - 1.1), fascia);
          if (side > 0) {
            const l0 = -(wallLeft[i] + 0.45), l1 = -(wallLeft[j % n] + 0.45);
            m.quad(at(i, l0, VERGE_Y - 1.1), at(j, l1, VERGE_Y - 1.1), at(j, v, VERGE_Y - 1.1), at(i, u, VERGE_Y - 1.1), under);
            // Under the deck: two girders along it and a row of lamps between them, so passing under is a moment.
            const girder = under.map(c => c * 0.8) as V3;
            for (const g of [-0.55, 0.55]) {
              const o0 = g * hw - 0.3, o1 = g * hw + 0.3, o2 = g * hw2 - 0.3, o3 = g * hw2 + 0.3, top = VERGE_Y - 1.1, low = VERGE_Y - 1.75;
              for (const [p, q] of [[o0, o2], [o1, o3]]) {
                m.quad(at(i, p, top), at(j, q, top), at(j, q, low), at(i, p, low), girder);
                m.quad(at(i, p, low), at(j, q, low), at(j, q, top), at(i, p, top), girder);
              }
              m.quad(at(i, o0, low), at(j, o2, low), at(j, o3, low), at(i, o1, low), girder);
            }
            if (i % 2 === 0) {
              const lamp = place === 'neon' ? rgb((look.glow ?? [0x3cf0ff, 0xff3cc8])[0]) : place === 'volcano' ? rgb(0xff9a3a) : rgb(0xfff1c8), w0 = hw * 0.3, w1 = hw2 * 0.3, h = VERGE_Y - 1.13;
              glowMesh.quad(at(i, -w0, h), mid(i, 0.45, -w1, h), mid(i, 0.45, w1, h), at(i, w0, h), lamp);
            }
          }
          if (place === 'neon' || place === 'volcano') {
            // A light bridge: two glowing lines along each edge face, seen from the road below and from afar.
            const glowColour = rgb(look.lava ? look.lava.hot : (look.glow ?? [0x3cf0ff, 0xff3cc8])[side > 0 ? 0 : 1]), uo = u + 0.03, vo = v + 0.03;
            for (const [h0, h1] of [[-0.12, -0.3], [-0.86, -1.0]]) {
              if (side > 0) glowMesh.quad(at(i, uo, VERGE_Y + h0), at(i, uo, VERGE_Y + h1), at(j, vo, VERGE_Y + h1), at(j, vo, VERGE_Y + h0), glowColour);
              else glowMesh.quad(at(i, -uo, VERGE_Y + h1), at(i, -uo, VERGE_Y + h0), at(j, -vo, VERGE_Y + h0), at(j, -vo, VERGE_Y + h1), glowColour);
            }
          }
        } else {
          const u0 = wall + 2.2, v0 = wall2 + 2.2, u1 = wall + 5.5, v1 = wall2 + 5.5, skirt = tone.map(v => v * 0.9) as V3;
          // Deeper on a steep bank, where the ground beneath sits lower (ground.ts).
          const di = 2.4 + 6 * Math.abs(Math.tan(bank[i % n])), dj = 2.4 + 6 * Math.abs(Math.tan(bank[j % n]));
          // Its foot reaches the drawn ground wherever that lies lower (beside a lower leg, over a carved hollow), so it
          // never hangs in the air as a sheet.
          const foot = (q: V3): V3 => { if (groundAt) { const g = groundAt(q[0], q[2]) - 0.3; if (g < q[1]) q[1] = g; } return q; };
          if (side > 0) m.quad(at(i, u0, VERGE_Y), foot(at(i, u1, VERGE_Y - di)), foot(at(j, v1, VERGE_Y - dj)), at(j, v0, VERGE_Y), skirt);
          else m.quad(foot(at(i, -u1, VERGE_Y - di)), at(i, -u0, VERGE_Y), at(j, -v0, VERGE_Y), foot(at(j, -v1, VERGE_Y - dj)), skirt);
        }
        const style = styleAt(i, side);
        barrierSegment(m, at, i, side, wall, wall2, d, style, look);
        // An end block where the barrier changes style, and a catch fence behind tyre walls.
        if (styleAt((i + n - 1) % n, side) !== style) {
          const p = at(i, side * (wall + 0.5), VERGE_Y), q = at(j, side * (wall2 + 0.5), VERGE_Y);
          const len = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1;
          m.box(p[0], p[1], p[2], (q[0] - p[0]) / len, (q[2] - p[2]) / len, 0.7, 1.15, 1.2, rgb(look.pitWall[0], 0.85), rgb(look.pitWall[0]));
        }
        if (style === 'tyres' && look.barrier !== 'neon' && !sponsorAhead(d, side)) catchFence(m, at, i, side, wall, wall2);
        // Alpine: orange and black snow poles just behind the barrier every 15 m or so, as on a mountain road.
        if (place === 'alpine' && !deck && style !== 'tyres' && !sponsorAhead(d, side) && i % Math.max(2, Math.round(15 / step)) === 0) {
          const p = at(i, side * (wall + 0.9), VERGE_Y), q = at(i + 1, side * (wall2 + 0.9), VERGE_Y), len = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1;
          const fx = (q[0] - p[0]) / len, fz = (q[2] - p[2]) / len;
          m.box(p[0], p[1] - 0.2, p[2], fx, fz, 0.09, 0.09, 1.3, rgb(0xff6a14));
          m.box(p[0], p[1] + 1.1, p[2], fx, fz, 0.1, 0.1, 0.28, rgb(0x16181c));
          m.box(p[0], p[1] + 1.38, p[2], fx, fz, 0.1, 0.1, 0.28, rgb(0xff6a14));
        }

      }
    }
    triangles += m.triangles;
    const g = m.build();
    if (g) chunks.push(g);
  }
  const gg = glowMesh.build();
  if (gg) glow.push(gg);
  triangles += glowMesh.triangles;

  // Paint on the road: the start/finish chequer and the grid boxes.
  const paintMesh = new MeshBuilder();
  const decal = (d0: number, d1: number, o0: number, o1: number, colour: V3) => {
    const p = (d: number, o: number): V3 => { const f = query.pointAt(d, o); return [f.x, f.y + PAINT_Y, f.z]; };
    paintMesh.quad(p(d0, o0), p(d0, o1), p(d1, o1), p(d1, o0), colour);
  };
  const hw0 = halfWidth[0];
  const squares = Math.max(8, Math.round((2 * hw0) / 0.9));
  const size = (2 * hw0) / squares;
  for (let r = 0; r < 3; r++) for (let c = 0; c < squares; c++) {
    decal(-1.5 * size + r * size, -0.5 * size + r * size, -hw0 + c * size, -hw0 + (c + 1) * size, (r + c) % 2 ? rgb(0x18181b) : paint);
  }
  for (const slot of data.grid) {
    const front = slot.distance + 1.4 * scale, w = 1.15 * scale, t = 0.2 * Math.sqrt(scale);
    decal(front - t, front, slot.offset - w, slot.offset + w, paint);
    decal(front - 2.6 * scale, front - t, slot.offset - w, slot.offset - w + t, paint);
    decal(front - 2.6 * scale, front - t, slot.offset + w - t, slot.offset + w, paint);
  }
  // Bridge piers under the raised leg of a crossing, wherever it stands clear of the road below.
  for (const cr of crossings) {
    const centre = (cr.upper.from + ((cr.upper.to - cr.upper.from) % lap + lap) % lap / 2) % lap;
    const lowerMid = (cr.lower.from + ((cr.lower.to - cr.lower.from) % lap + lap) % lap / 2) % lap;
    const pier = deckColours(look)[2];
    const c0 = Math.round(centre / step), reach = Math.round(260 / step);
    for (let k = -reach; k <= reach; k += 3) {
      const i = ((c0 + k) % n + n) % n, top = y[i] - 1.1 - Math.abs(Math.tan(bank[i])) * halfWidth[i];
      const foot = groundAt ? Math.min(-0.8, groundAt(x0(i), z0(i)) - 0.6) : -0.8;
      if (top - foot < 1.2) continue;
      let overRoad = false;
      const l0 = Math.round(lowerMid / step), lr = Math.round(80 / step);
      for (let q = -lr; q <= lr && !overRoad; q++) {
        const m2 = ((l0 + q) % n + n) % n;
        if (Math.hypot(x0(i) - x[m2], z0(i) - z[m2]) < Math.max(wallLeft[m2], wallRight[m2]) + 3) overRoad = true;
      }
      if (overRoad) continue;
      const j = (i + 1) % n, len = Math.hypot(x[j] - x[i], z[j] - z[i]) || 1;
      // A pier on the coast stands on four slim piles; elsewhere two columns.
      const piles = place === 'coast' ? [-0.8, -0.3, 0.3, 0.8] : [-0.55, 0.55], w = place === 'coast' ? 0.55 : 1.6;
      for (const f of piles) {
        const p = at(i, f * halfWidth[i], 0);
        paintMesh.box(p[0], foot, p[2], (x[j] - x[i]) / len, (z[j] - z[i]) / len, w, place === 'coast' ? 0.55 : 1.3, top - foot, pier);
      }
    }
  }
  // Abutments at both ends of every deck: a block from the ground to the deck, so no skirt ends in the air there.
  for (const cr of crossings) {
    for (const end of [cr.upper.from, cr.upper.to]) {
      const k = Math.round(end / step) % n, f = query.pointAt(end, (wallRight[k] - wallLeft[k]) / 2);
      const width = wallLeft[k] + wallRight[k] + 1.2, low = groundAt ? Math.min(f.y - 3, groundAt(f.x, f.z) - 0.6) : f.y - 3;
      paintMesh.box(f.x, low, f.z, f.forwardX, f.forwardZ, 3.2, width, f.y - 1.1 - low, deckColours(look)[0].map(v => v * 0.92) as V3);
    }
  }
  // Jump ramps: hazard stripes across the face, up to the lip.
  for (const ramp of data.ramps) {
    const stripes = Math.max(3, Math.round(ramp.length / 0.9));
    const hwr = halfWidth[Math.round(ramp.distance / step) % n];
    if (ramp.kind === 'side' && ramp.from !== undefined && ramp.to !== undefined) {
      // A wedge on part of the road (the query raises its height there): striped top, bevelled sides, a lip face,
      // in the place's accent so it reads as a choice beside the plain road.
      const lo = ramp.from, hi = ramp.to, bevel = 0.8, side = rgb(look.pitWall[1]);
      const pt = (d: number, o: number, h = PAINT_Y): V3 => { const f = query.pointAt(d, o); return [f.x, f.y + h, f.z]; };
      for (let k = 0; k < stripes; k++) {
        const d0 = ramp.distance + (ramp.length * k) / stripes, d1 = ramp.distance + (ramp.length * (k + 1)) / stripes;
        paintMesh.quad(pt(d0, lo), pt(d0, hi), pt(d1, hi), pt(d1, lo), k % 2 ? rgb(0x1b1b1f) : rgb(0xffc21a));
        paintMesh.quad(pt(d0, lo - bevel), pt(d0, lo), pt(d1, lo), pt(d1, lo - bevel), side);
        paintMesh.quad(pt(d0, hi), pt(d0, hi + bevel), pt(d1, hi + bevel), pt(d1, hi), side);
      }
      const lip = ramp.distance + ramp.length - 0.01;
      const a = pt(lip, lo), b = pt(lip, hi), base = (q: V3): V3 => [q[0], q[1] - ramp.height, q[2]];
      paintMesh.quad(a, base(a), base(b), b, side);
      paintMesh.quad(b, base(b), base(a), a, side);
    } else for (let k = 0; k < stripes; k++) {
      const d0 = ramp.distance + (ramp.length * k) / stripes, d1 = ramp.distance + (ramp.length * (k + 1)) / stripes;
      decal(d0, d1, -hwr, hwr, k % 2 ? rgb(0x1b1b1f) : rgb(0xffc21a));
    }
    // Coloured side rails along the ramp, rising with it, and a painted landing zone after the lip.
    const railColour = rgb(look.pitWall[1]);
    if (ramp.kind !== 'side') for (let d = ramp.distance; d < ramp.distance + ramp.length; d += step / 2) {
      for (const side of [-1, 1]) {
        const f = query.pointAt(d, side * (hwr + 0.25)), g = query.pointAt(d + step / 2, side * (hwr + 0.25));
        const len = Math.hypot(g.x - f.x, g.z - f.z) || 1;
        paintMesh.box(f.x, Math.min(f.y, g.y) - 0.1, f.z, (g.x - f.x) / len, (g.z - f.z) / len, len + 0.05, 0.35, Math.abs(g.y - f.y) + 0.55, railColour);
      }
    }
    const land = ramp.distance + ramp.length + 12 * scale;
    for (let k = 0; k < 6; k++) {
      const d0 = land + k * 4 * scale, d1 = d0 + 2 * scale;
      decal(d0, d1, -hwr * 0.85, hwr * 0.85, k % 2 ? rgb(look.pitWall[2]) : rgb(look.pitWall[1]));
    }
  }
  // Distance boards before each tight corner: 3, 2 and 1 bars at 150, 100 and 50 m (class-scaled), on the outside of
  // the approach, a white panel on a post facing the oncoming cars.
  const boardsAt: number[] = [];
  for (const corner of data.corners) {
    if (corner.radius > 40 * scale || corner.kind === 'kink') continue;
    const approach = query.ahead(0, corner.from);
    if (approach < 200 * scale || approach > lap - 40 * scale) continue;
    const side = corner.dir > 0 ? -1 : 1;
    // The three boards or none: a set broken by a jump or a bridge, crowding another set, or standing in front of a
    // sponsor board on the same side (it would hide the creator's billboard), reads as a mistake.
    if ([3, 2, 1].some(k => { const d = corner.from - k * 50 * scale; return jumpZone(d) || onDeck(d) || startZone(d) || boardsAt.some(b => Math.abs(query.ahead(b, d)) < 25 * scale || Math.abs(query.ahead(d, b)) < 25 * scale) || sponsors.some(sp => sp.side === (corner.dir > 0 ? -1 : 1) && (query.ahead(d, sp.d) < 70 * scale || query.ahead(sp.d, d) < 10 * scale)); })) continue;
    for (const k of [3, 2, 1]) boardsAt.push(((corner.from - k * 50 * scale) % lap + lap) % lap);
    for (const digit of [3, 2, 1]) {
      const d = corner.from - digit * 50 * scale, k = Math.round(((d % lap) + lap) % lap / step) % n;
      if (jumpZone(d) || onDeck(d) || startZone(d)) continue;
      const wall = side > 0 ? wallRight[k] : wallLeft[k], f = query.pointAt(((d % lap) + lap) % lap, side * (wall + 1.4));
      const s = Math.sqrt(scale), fx = f.forwardX, fz = f.forwardZ, rx = f.rightX, rz = f.rightZ, h = f.y;
      const B = 1.6 * s; // the panel's size
      const foot = Math.min(h, groundAt ? groundAt(f.x, f.z) : h) - 0.3;
      paintMesh.box(f.x, foot, f.z, fx, fz, 0.18, 0.18, h + 1.4 * s + B - foot, rgb(0x3a3d44));
      // The panel faces back along the road (-forward): a thin box a little toward the oncoming cars.
      const px = f.x - fx * 0.1, pz = f.z - fz * 0.1;
      paintMesh.box(px, h + 1.4 * s, pz, rx, rz, 0.8 * B, 0.08, B, rgb(0xf4f4f0));
      const seg = (u0: number, v0: number, u1: number, v1: number) => {
        // u across the panel (from its left as seen by a driver), v up; a black bar just in front of the panel.
        const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
        const qx = px - fx * 0.05 - rx * cu * B * side, qz = pz - fz * 0.05 - rz * cu * B * side; // measured: right-side boards read mirrored otherwise
        paintMesh.box(qx, h + 1.4 * s + v0 * B, qz, rx, rz, Math.max(0.08, Math.abs(u1 - u0)) * B, 0.04, Math.max(0.08, v1 - v0) * B, rgb(0x15161a));
      };
      // Countdown bars (3, 2, 1), symmetric so they read the same from either side of the road.
      for (let k = 0; k < digit; k++) { const u = (k - (digit - 1) / 2) * 0.17; seg(u - 0.05, 0.14, u + 0.05, 0.86); }
    }
  }
  // The pit lane: a hatched entry peeling off the road before the line on the pit side, and its line to the grid.
  {
    const pit = data.scenery.kinds.findIndex(k => k.id === 'track-pit-building');
    const row = pit >= 0 ? data.scenery.items.find(it => it[0] === pit) : undefined;
    if (row) {
      const p = query.locate(row[1], row[2], 0);
      const side = p.offset >= 0 ? 1 : -1, hw0 = halfWidth[0];
      // On the last straight before the grid only: walk back from the grid while the road runs straight.
      let back = lap - 60 * scale;
      while (back > lap - 260 * scale && Math.abs(track.curvature[Math.round(back / step) % n]) < 1 / (150 * scale)) back -= step;
      const room = lap - 60 * scale - back;
      const from = back + Math.max(0, room - 120 * scale), mid = from + Math.min(70 * scale, room * 0.5);
      for (let k = 0; k < 10; k++) {
        const d0 = from + ((mid - from) * k) / 10, d1 = d0 + ((mid - from) / 10) * 0.5, wide = 0.6 + (2.6 * k) / 10;
        decal(d0, d1, side > 0 ? hw0 - wide : -hw0, side > 0 ? hw0 : -hw0 + wide, rgb(0xf4f4ef));
      }
      for (let d = mid; d < lap - 4 * scale; d += 6 * scale) decal(d, d + 3 * scale, side > 0 ? hw0 - 0.55 : -hw0 + 0.35, side > 0 ? hw0 - 0.35 : -hw0 + 0.55, rgb(0xf4f4ef));
    }
  }
  const pg = paintMesh.build();
  if (pg) chunks.push(pg);
  triangles += paintMesh.triangles;
  glowBuilder = null;
  return { chunks, glow, triangles };
}

/** The tightest curvature within about 15 m of sample i. */
function tightness(track: Track, i: number): number {
  const reach = Math.round(15 / track.step);
  let most = 0;
  for (let k = -reach; k <= reach; k++) most = Math.max(most, Math.abs(track.curvature[(i + k + track.count) % track.count]));
  return most;
}

/** The outside of the bend at sample i: -1 left (a right-hander), +1 right, 0 straight. */
function outsideOf(track: Track, i: number): number {
  const k = track.curvature[(i - Math.round(8 / track.step) + track.count) % track.count] + track.curvature[i];
  return Math.abs(k) < 1e-4 ? 0 : k > 0 ? -1 : 1;
}

type Style = 'armco' | 'jersey' | 'concrete' | 'tyres' | 'neon' | 'tall' | 'deck' | 'seawall' | 'low';
/** The environment of the track being built (bridges are dressed for their place). */
let place: string = 'circuit';
/** Clear landing after a lip per class, metres, times the elevation's factor (trackgen/height.ts LANDING, ELEVATION). */
const LANDING = { kart: 45, regular: 70, scifi: 90 } as const;
/** Where unlit strips of the chunk being built go. */
let glowBuilder: MeshBuilder | null = null;
/** Height of the walls along a jump on the track being built. */
let tallTop = 3.6;

/** One patch of barrier on one side, from the wall face outward. */
function barrierSegment(m: MeshBuilder, at: (i: number, o: number, h?: number) => V3, i: number, side: number, wall: number, wall2: number, d: number, style: Style, look: Look): void {
  const j = i + 1;
  // A strip of the barrier's profile: from (out0, h0) to (out1, h1), facing the road side.
  const strip = (out0: number, h0: number, out1: number, h1: number, colour: V3, t0 = 0, t1 = 1) => {
    const p = (t: number, out: number, h: number): V3 => {
      const a = at(i, side * (wall + out), h + VERGE_Y), b = at(j, side * (wall2 + out), h + VERGE_Y);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    };
    // The face looks toward the road (-side): order so the normal points that way.
    if (side < 0) m.quad(p(t0, out0, h0), p(t1, out0, h0), p(t1, out1, h1), p(t0, out1, h1), colour);
    else m.quad(p(t1, out0, h0), p(t0, out0, h0), p(t0, out1, h1), p(t1, out1, h1), colour);
  };
  const block = Math.floor(d / 5) % 2;
  if (style === 'tyres') {
    // Columns of three tyres, bound in a painted band, standing against the barrier behind them.
    const black = rgb(0x232427), band = rgb(block ? look.tyreBand[0] : look.tyreBand[1]);
    const a0 = at(i, side * (wall + 0.42), VERGE_Y), a1 = at(j, side * (wall2 + 0.42), VERGE_Y);
    const length = Math.hypot(a1[0] - a0[0], a1[2] - a0[2]) || 1;
    const fx = (a1[0] - a0[0]) / length, fz = (a1[2] - a0[2]) / length;
    const columns = Math.max(1, Math.round(length / 0.85));
    const radius = 0.4;
    for (let k = 0; k < columns; k++) {
      const t = (k + 0.5) / columns;
      const cx = a0[0] + (a1[0] - a0[0]) * t, cy = a0[1] + (a1[1] - a0[1]) * t, cz = a0[2] + (a1[2] - a0[2]) * t;
      const turn = (k % 2) * 0.5;
      // Points round the column: cos along the barrier, sin away from the road's side (the back is never seen).
      const point = (q: number, h: number, r: number): V3 => {
        const angle = (q / 6) * Math.PI * 2 + turn;
        return [cx + r * (Math.cos(angle) * fx + Math.sin(angle) * fz), cy + h, cz + r * (Math.cos(angle) * fz - Math.sin(angle) * fx)];
      };
      for (let q = 0; q < 6; q++) {
        if (side * Math.sin(((q + 0.5) / 6) * Math.PI * 2 + turn) < -0.35) continue;
        for (let tier = 0; tier < 3; tier++) {
          const colour = tier === 1 ? band : black, h = tier * 0.3;
          m.quad(point(q, h, radius), point(q + 1, h, radius), point(q + 1, h + 0.15, radius * 1.07), point(q, h + 0.15, radius * 1.07), colour.map(v => v * 0.86) as V3);
          m.quad(point(q, h + 0.15, radius * 1.07), point(q + 1, h + 0.15, radius * 1.07), point(q + 1, h + 0.3, radius), point(q, h + 0.3, radius), colour);
        }
      }
      for (let q = 0; q < 6; q++) m.tri(point(q, 0.9, radius), point(q + 1, 0.9, radius), [cx, cy + 0.84, cz], rgb(0x161618));
    }
    barrierSegment(m, at, i, side, wall + 0.85, wall2 + 0.85, d, look.barrier, look);
    return;
  }
  if (style === 'armco') {
    const rail = rgb(look.barrierColors[0]), post = rgb(look.barrierColors[1], 0.8);
    strip(0, 0.42, 0, 0.54, rail);
    strip(0, 0.54, 0.07, 0.66, rail.map(v => v * 0.82) as V3);
    strip(0.07, 0.66, 0, 0.78, rail.map(v => v * 1.08) as V3);
    strip(0, 0.78, 0.16, 0.8, rail);
    if (i % 2 === 0) {
      const a = at(i, side * (wall + 0.24), VERGE_Y), b = at(j, side * (wall2 + 0.24), VERGE_Y);
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      m.box(a[0], a[1], a[2], (b[0] - a[0]) / len, (b[2] - a[2]) / len, 0.14, 0.14, 0.86, post);
    }
    return;
  }
  if (style === 'jersey') {
    const colour = rgb(look.barrierColors[block]);
    strip(0, 0, 0.06, 0.26, colour.map(v => v * 0.85) as V3);
    strip(0.06, 0.26, 0.2, 0.9, colour);
    strip(0.2, 0.9, 0.42, 0.9, colour.map(v => v * 1.05) as V3);
    return;
  }
  if (style === 'tall') {
    // A jump's run-up and landing: a low angled panel in the place's colours, chevron blocks, and a tall catch
    // fence behind it (the collision stays at the wall line, at lip + 1.6 m; the fence shows where it is).
    const [base, bandA, bandB] = look.pitWall;
    const block = Math.floor(d / 4) % 2;
    strip(0, 0, 0.25, 0.75, rgb(block ? bandA : bandB));
    strip(0.25, 0.75, 0.45, 0.75, rgb(base));
    const fence = rgb(0x5b626b), cable = rgb(0x9aa3ad);
    const p = (k: number, w: number, h: number): V3 => at(k, side * (w + 0.5), h + VERGE_Y);
    for (const h of [1.4, 2.2, 3.0, tallTop]) {
      const a0 = p(i, wall, h), b0 = p(i + 1, wall2, h), a1 = p(i, wall, h + 0.06), b1 = p(i + 1, wall2, h + 0.06);
      if (side < 0) m.quad(a0, b0, b1, a1, cable); else m.quad(b0, a0, a1, b1, cable);
    }
    if (i % 2 === 0) {
      const a = p(i, wall, 0), b2 = p(i + 1, wall2, 0), len = Math.hypot(b2[0] - a[0], b2[2] - a[2]) || 1;
      m.box(a[0], a[1], a[2], (b2[0] - a[0]) / len, (b2[2] - a[2]) / len, 0.14, 0.14, tallTop + 0.1, fence);
    }
    return;
  }
  if (style === 'seawall') {
    // A low sea wall with a steel railing: the water shows over it.
    const [base] = look.pitWall, rail = rgb(0xe9eef2), post = rgb(0x6f7a84);
    strip(0, 0, 0, 0.45, rgb(base, 0.9));
    strip(0, 0.45, 0.35, 0.45, rgb(base));
    for (const h of [0.75, 1.05]) strip(0.15, h, 0.15, h + 0.06, rail);
    if (i % 2 === 0) {
      const a = at(i, side * (wall + 0.15), VERGE_Y), b2 = at(i + 1, side * (wall2 + 0.15), VERGE_Y), len = Math.hypot(b2[0] - a[0], b2[2] - a[2]) || 1;
      m.box(a[0], a[1], a[2], (b2[0] - a[0]) / len, (b2[2] - a[2]) / len, 0.08, 0.08, 1.12, post);
    }
    return;
  }
  if (style === 'deck') {
    // The bridge's parapet, dressed for its place.
    const a = at(i, side * (wall + 0.15), VERGE_Y), b2 = at(i + 1, side * (wall2 + 0.15), VERGE_Y), len = Math.hypot(b2[0] - a[0], b2[2] - a[2]) || 1;
    const fx = (b2[0] - a[0]) / len, fz = (b2[2] - a[2]) / len;
    if (place === 'circuit') {
      // A steel truss: a kerb, posts, a top chord and diagonals.
      const steel = rgb(0xc8342c), steelDark = rgb(0x8f2420);
      strip(0, 0, 0, 0.35, rgb(look.pitWall[0], 0.8));
      // Chords and diagonals have both faces: the truss is seen from the road below as well as from the deck.
      const chord = (h0: number, h1: number, colour: V3) => {
        strip(0.05, h0, 0.05, h1, colour);
        const u0 = at(i, side * (wall + 0.07), h0 + VERGE_Y), u1 = at(j, side * (wall2 + 0.07), h0 + VERGE_Y);
        const v0 = at(i, side * (wall + 0.07), h1 + VERGE_Y), v1 = at(j, side * (wall2 + 0.07), h1 + VERGE_Y);
        if (side < 0) m.quad(u1, u0, v0, v1, colour); else m.quad(u0, u1, v1, v0, colour);
      };
      chord(3.1, 3.35, steel);
      chord(1.1, 1.22, steelDark);
      m.box(a[0], a[1], a[2], fx, fz, 0.22, 0.22, 3.35, steel);
      const up = i % 2 === 0;
      const p0 = at(i, side * (wall + 0.1), VERGE_Y + (up ? 0.3 : 3.1)), p1 = at(i + 1, side * (wall2 + 0.1), VERGE_Y + (up ? 3.1 : 0.3));
      const q0: V3 = [p0[0], p0[1] + 0.18, p0[2]], q1: V3 = [p1[0], p1[1] + 0.18, p1[2]];
      m.quad(p0, p1, q1, q0, steelDark);
      m.quad(p1, p0, q0, q1, steelDark);
    } else if (place === 'neon' || place === 'volcano') {
      strip(0, 0, 0, 0.9, rgb(look.barrierColors[0]));
      strip(0, 0.9, 0.3, 0.9, rgb(look.barrierColors[1]));
      if (glowBuilder) {
        const target = glowBuilder, glow = rgb(look.lava ? look.lava.hot : (look.glow ?? [0x3cf0ff, 0xff3cc8])[side > 0 ? 0 : 1]);
        const q = (t: number, h: number): V3 => { const u = at(i, side * (wall - 0.02), h + VERGE_Y), v = at(i + 1, side * (wall2 - 0.02), h + VERGE_Y); return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t]; };
        if (side < 0) target.quad(q(0, 0.7), q(1, 0.7), q(1, 0.86), q(0, 0.86), glow); else target.quad(q(1, 0.7), q(0, 0.7), q(0, 0.86), q(1, 0.86), glow);
      }
    } else {
      // Timber and rope (canyon), a pier's white rail on grey planks (coast).
      const coast = place === 'coast';
      const timber = rgb(coast ? 0x9c8f7c : 0x6e4a2e), rope = rgb(coast ? 0xf2efe6 : 0xc9a46a), post = coast ? rope : timber;
      strip(0, 0, 0, 0.25, timber);
      for (const h of coast ? [0.55, 1.05] : [0.6, 1.1]) strip(0.05, h, 0.05, h + (coast ? 0.09 : 0.05), rope);
      m.box(a[0], a[1], a[2], fx, fz, 0.2, 0.2, coast ? 1.15 : 1.25, post);
    }
    return;
  }
  if (style === 'low') {
    // A low wall (0.45 m) in the place's colours with a glowing top line at night.
    const [base, bandA, bandB] = look.pitWall;
    strip(0, 0, 0, 0.45, rgb(Math.floor(d / 6) % 2 ? bandA : bandB));
    strip(0, 0.45, 0.3, 0.45, rgb(base));
    if (look.barrier === 'neon' && glowBuilder) {
      const target = glowBuilder, glowColour = rgb((look.glow ?? [0x3cf0ff, 0xff3cc8])[side > 0 ? 0 : 1]);
      const p = (t: number, h: number): V3 => { const a = at(i, side * (wall - 0.02), h + VERGE_Y), b = at(i + 1, side * (wall2 - 0.02), h + VERGE_Y); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
      if (side < 0) target.quad(p(0, 0.32), p(1, 0.32), p(1, 0.42), p(0, 0.42), glowColour); else target.quad(p(1, 0.32), p(0, 0.32), p(0, 0.42), p(1, 0.42), glowColour);
    }
    return;
  }
  if (style === 'neon') {
    const wallColour = rgb(look.barrierColors[0]), cap = rgb(look.barrierColors[1]);
    strip(0, 0, 0, 1.0, wallColour);
    strip(0, 1.0, 0.3, 1.0, cap);
    const glow = rgb((look.glow ?? [0x3cf0ff, 0xff3cc8])[side > 0 ? 0 : 1]);
    if (glowBuilder) {
      const target = glowBuilder;
      // The same profile strip, emitted into the unlit builder a hair in front of the wall.
      const p = (t: number, out: number, h: number): V3 => {
        const a = at(i, side * (wall + out), h + VERGE_Y), b = at(i + 1, side * (wall2 + out), h + VERGE_Y);
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      };
      const band = (h0: number, h1: number, colour: V3) => {
        if (side < 0) target.quad(p(0, -0.02, h0), p(1, -0.02, h0), p(1, -0.02, h1), p(0, -0.02, h1), colour);
        else target.quad(p(1, -0.02, h0), p(0, -0.02, h0), p(0, -0.02, h1), p(1, -0.02, h1), colour);
      };
      band(0.82, 0.94, glow);
      if (Math.floor(d / 6) % 2 === 0) band(0.18, 0.26, glow.map(v => v * 0.7) as V3);
    }
    return;
  }
  const [base, bandA, bandB] = look.pitWall;
  const panel = Math.floor(d / 7.5) % 2 ? bandA : bandB;
  strip(0, 0, 0, 0.32, rgb(base, 0.9));
  strip(0, 0.32, 0, 0.88, rgb(panel));
  strip(0, 0.88, 0, 1.1, rgb(base));
  strip(0, 1.1, 0.35, 1.1, rgb(base, 1.05));
}

/** A catch fence behind a tyre wall: posts every other sample and three cables, facing the road. */
function catchFence(m: MeshBuilder, at: (i: number, o: number, h?: number) => V3, i: number, side: number, wall: number, wall2: number): void {
  const out = 2.0, steel = rgb(0x5b626b), cable = rgb(0x8a929c);
  const p = (k: number, w: number, h: number): V3 => at(k, side * (w + out), h + VERGE_Y);
  for (const h of [1.6, 2.6, 3.6]) {
    const a0 = p(i, wall, h), b0 = p(i + 1, wall2, h), a1 = p(i, wall, h + 0.05), b1 = p(i + 1, wall2, h + 0.05);
    if (side < 0) m.quad(a0, b0, b1, a1, cable); else m.quad(b0, a0, a1, b1, cable);
  }
  if (i % 2 === 0) {
    const a = p(i, wall, 0), b = p(i + 1, wall2, 0);
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    m.box(a[0], a[1], a[2], (b[0] - a[0]) / len, (b[2] - a[2]) / len, 0.12, 0.12, 4.0, steel);
  }
}

/** Fascia, underside and piers of a bridge, by place: steel on the circuit, timber in the canyon, a pier's planks on
 *  the coast, dark steel at night. */
function deckColours(look: Look): [V3, V3, V3] {
  if (place === 'circuit') return [rgb(0x9aa1a9), rgb(0x8d959e), rgb(0x7d858e)];
  if (place === 'canyon') return [rgb(0x7a5236), rgb(0x8a6142), rgb(0x6e4a2e)];
  if (place === 'coast') return [rgb(0xe9e4d8), rgb(0x8c7e6a), rgb(0x4f4336)];
  if (place === 'alpine') return [rgb(0x7a4a2a), rgb(0x9a7354), rgb(0x8a8f96)];
  if (place === 'volcano') return [rgb(0x2a2426), rgb(0x3a3133), rgb(0x1f1a1b)];
  return [rgb(look.barrierColors[0]), rgb(0x232845), rgb(0x1b1f33)];
}
