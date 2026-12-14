// Purpose-built sheet metal for the five retooled road families. All LODs use the same hard points.
import { cabinFloor } from './design';
import type { Design, Door, Damage, Lod } from './design';
import type { Surfaces } from './body-surfaces';
import type { Vec3 } from './modeling';
import { eachTextTexel, textWidth } from './pixel/livery-font';
import { coachworkFinish } from './road-finish';
import { parcelBox, busEquipment } from './road-service';
import { uv, type Quad, roadSections, shoulder, type RoadFamily } from './road-sections';

const families: Partial<Record<string, RoadFamily>> = {
  'police/american/1': 'cruiser',
  'compact/european/1': 'hatch',
  'compact/american/1': 'hatch',
  'sports/european/4': 'hatch',
  'pickup/american/1': 'pickup',
  'pickup/middle-east/1': 'pickup',
  'truck/american/2': 'parcel',
  'bus/american/1': 'bus',
};
export const coachFamily = (id: string) => families[id];
const white = '#ffffff',
  ink = '#24333d',
  iron = '#536872',
  bright = '#cbd4ce';
const sides = [-1, 1];
export function builtRoadBody(
  d: Design,
  doors: Door[],
  body: Surfaces,
  panels: Map<string, Surfaces>,
  damage: Damage,
  detail?: Lod,
) {
  const f = families[d.id];
  if (!f) return false;
  const far = detail === 'far',
    near = !detail,
    w = d.width / 2,
    l = d.length / 2,
    crew = d.sideDoors === 4;
  const racing = d.id === 'sports/european/4';
  const shell = roadSections(f, d.height, crew);
  if (racing) {
    // The race driver sits farther forward. Bring the pillar closer and splay the header
    // so the driver's inside sightline clears it on corner entry.
    shell.cabin[1] = -0.86; // Rear wing mounts directly above the liftback.
    shell.cabin[2] = 0.31;
    shell.cabin[3] = 0.585;
    shell.eave = 0.91;
    shell.roof = 1.414;
  }
  const [back, backTop, frontTop, front] = shell.cabin;
  const part = (n: string) => panels.get(n) ?? body;
  const waist = (u: number) => shoulder(shell.sides, u)[1];
  const wide = (u: number) =>
    shoulder(shell.sides, u)[0] *
    (w -
      (racing ? 0.013 : f === 'pickup' && near ? 0.011 : f === 'parcel' ? 0.002 : f === 'bus' ? 0.005 : 0));
  const sideDoor = (u: number, side: number) =>
    doors.find((p) => p.side === side && p.rear <= u * l && u * l <= p.front);
  const wall = (u: number, side: number) => part(sideDoor(u, side)?.name ?? 'body');
  const inside: Vec3 = [0, 0.52, 0];
  const tint = d.pixel.tint === 'limo' ? '#172a38' : d.pixel.tint === 'dark' ? '#34545f' : '#5b8692';
  const breakAt = (a: number[]) => [...new Set(a.map((n) => +n.toFixed(6)))].sort((a, b) => a - b);
  const at = (side: number, u: number, y: number, scale = 1): Vec3 => [side * wide(u) * scale, y, u * l];
  const wheelCut = (u: number) => {
    const offset = Math.abs(Math.abs(u * l) - d.base / 2),
      r = d.radius + 0.044;
    if (offset > r) return d.clearance;
    return d.radius + Math.sqrt(Math.max(0, r * r - offset * offset));
  };
  const deckWidth = (u: number) =>
    wide(u) * (f === 'pickup' && u < back ? 0.945 : f === 'cruiser' ? 0.86 : 0.91);
  const tailHingeY = doors.find((door) => door.name === 'tailgate')?.hinge[1] ?? d.belt - 0.42;
  const pickupGateHalfWidth = deckWidth(-1) * 0.87;
  // Door cuts run through the skin, including the rising belt and the faceted wheel mouths.
  const edges = breakAt([
    ...shell.sides
      .filter((p) => !(far && f === 'pickup' && [-0.82, -0.38, 0.05, 0.94].includes(p[0])))
      .map((p) => p[0]),
    back,
    front,
    ...(near ? doors.filter((p) => p.side).flatMap((p) => [p.rear / l, p.front / l]) : []),
    ...(!far
      ? [-1, 1].flatMap((axle) =>
          [-1.01, -0.99, -0.71, 0, 0.71, 0.99, 1.01].map(
            (k) => ((axle * d.base) / 2 + k * (d.radius + 0.044)) / l,
          ),
        )
      : []),
  ]);
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1],
      b = edges[i],
      u = (a + b) / 2;
    const floor = (n: number) =>
      f === 'hatch' && n < -0.68
        ? Math.max(far ? d.clearance : wheelCut(n), 0.39 - (0.25 * (1 + n)) / 0.32)
        : f === 'hatch' && (Math.abs(n * l) < d.base / 2 - d.radius - 0.05 || n > 0.91)
          ? 0.065
          : Math.max(
              far ? d.clearance : wheelCut(n),
              f === 'bus' ? d.clearance + 0.53 * Math.max(0, (-0.75 - n) * 4) : 0,
            );
    for (const s of sides) {
      if (f === 'bus' && s < 0 && sideDoor(u, s) && !far) continue;
      const surface = wall(u, s),
        loA = floor(a),
        loB = floor(b);
      const edge = (n: number, lo: number) => Math.max(waist(n) - 0.12, lo + 0.022);
      const panel: Quad = [at(s, a, loA), at(s, b, loB), at(s, b, edge(b, loB)), at(s, a, edge(a, loA))];
      // Cruiser door blanks are patrol blue. The outer rear fenders remain full body colour.
      const finish = f === 'cruiser' && u > -0.51 && u < 0.52 ? surface.trim : surface.paint;
      finish.quad(...panel, inside, white);
      const lip = (n: number): Vec3 => [s * deckWidth(n), Math.max(waist(n), floor(n) + 0.065), n * l];
      const seam = (n: number, lo: number): Vec3 => [s * wide(n), edge(n, lo) + 0.048, n * l];
      if (!near) surface.paint.quad(panel[3], panel[2], lip(b), lip(a), inside, white);
      else {
        surface.paint.quad(panel[3], panel[2], seam(b, loB), seam(a, loA), inside, '#c6c6c6');
        surface.paint.quad(seam(a, loA), seam(b, loB), lip(b), lip(a), inside, '#fafafa');
      }
      if (!far && Math.max(loA, loB) > d.clearance + 0.08) {
        const inner = (p: Vec3): Vec3 => [p[0] - s * d.tyre * 0.88, p[1], p[2]];
        body.lit.quad(panel[0], inner(panel[0]), inner(panel[1]), panel[1], [0, 1.2, u * l], ink);
      }
      if (
        near &&
        Math.max(loA, loB) > d.clearance + 0.09 &&
        Math.abs(Math.abs(u * l) - d.base / 2) < d.radius + 0.06
      ) {
        // The wheel opening has a folded outer lip. Its vertical stamping flares out
        // over the tyre and turns sharply back into the broad side panel.
        const rim = (p: Vec3, rise: number, protrusion: number): Vec3 => [
          s * Math.min(w, Math.abs(p[0]) + protrusion),
          p[1] + rise,
          p[2],
        ];
        const p = panel[0],
          q = panel[1];
        surface.lit.quad(
          rim(p, 0, 0.003),
          rim(q, 0, 0.003),
          rim(q, 0.033, 0.011),
          rim(p, 0.033, 0.011),
          inside,
          iron,
        );
        surface.paint.quad(
          rim(p, 0.033, 0.011),
          rim(q, 0.033, 0.011),
          rim(q, 0.081, 0.003),
          rim(p, 0.081, 0.003),
          inside,
          '#e5e5e5',
        );
      }
      if (near && sideDoor(u, s)) {
        const door = sideDoor(u, s)!;
        if (Math.abs(a * l - door.rear) < 0.001) {
          const p = panel[0],
            q = panel[3];
          surface.lit.beam([p[0], p[1] + 0.025, p[2] + 0.008], [q[0], q[1], q[2] + 0.008], 0.014, ink);
        }
      }
      if (!far && (f !== 'pickup' || u >= back)) {
        coachworkFinish(d, surface, panel, inside, s, near, f === 'bus' || f === 'parcel');
      }
    }
    if ((u >= back && u <= front) || (f === 'pickup' && u < back) || (f === 'parcel' && u < back)) continue;
    const top = (n: number, s: number): Vec3 => [s * deckWidth(n), waist(n), n * l];
    const lid = part(u > front ? 'bonnet' : f === 'hatch' ? 'tailgate' : 'bootLid');
    (f === 'cruiser' ? lid.trim : lid.paint).quad(
      top(a, -1),
      top(a, 1),
      top(b, 1),
      top(b, -1),
      inside,
      white,
    );
    if (!far && (d.pixel.pattern === 'twinStripes' || (racing && d.pixel.pattern === 'rally')))
      for (const side of sides) {
        const stripe = (u: number, x: number): Vec3 => [side * w * x, waist(u) + 0.002, u * l];
        lid.trim.quad(stripe(a, 0.17), stripe(a, 0.28), stripe(b, 0.28), stripe(b, 0.17), inside, white);
      }
  }
  for (const end of sides) {
    const u = end,
      y = waist(u),
      x = wide(u),
      top = deckWidth(u);
    const bumper = part(end > 0 ? 'bumperFront' : 'bumperRear');
    const tailgate = end < 0 && (f === 'pickup' || f === 'hatch');
    const endPanel = tailgate ? part(panels.has('tailgate') ? 'tailgate' : 'bootLid') : bumper;
    const baseY =
      (f === 'hatch' ? (end < 0 ? 0.39 : 0.065) : d.clearance) + (f === 'bus' && end < 0 ? 0.53 : 0);
    const apron = f === 'bus' ? part(end > 0 ? 'bonnet' : 'bootLid') : endPanel;
    const pickupRear = f === 'pickup' && end < 0;
    const gateY = pickupRear ? tailHingeY : tailgate ? baseY + 0.16 : baseY;
    const crease = Math.max(y - 0.12, gateY + 0.022);
    const blank = (
      surface: Surfaces,
      bottom: number,
      lowerWidth: number,
      upper: number,
      upperWidth: number,
    ) =>
      surface.paint.quad(
        [-lowerWidth, bottom, u * l],
        [lowerWidth, bottom, u * l],
        [upperWidth, upper, u * l],
        [-upperWidth, upper, u * l],
        inside,
        white,
      );
    if (pickupRear && !far) {
      blank(apron, gateY, pickupGateHalfWidth, y, pickupGateHalfWidth);
      // Rear lamp pillars are fixed to the quarter panels. The narrower gate drops between them.
      for (const s of sides) {
        for (const [bottom, outerLow, upper, outerHigh] of [
          [gateY, x, crease, x],
          [crease, x, y, top],
        ])
          bumper.paint.quad(
            [s * pickupGateHalfWidth, bottom, -l],
            [s * outerLow, bottom, -l],
            [s * outerHigh, upper, -l],
            [s * pickupGateHalfWidth, upper, -l],
            inside,
            white,
          );
        bumper.paint.quad(
          [s * pickupGateHalfWidth, gateY, -l],
          [s * pickupGateHalfWidth, y, -l],
          [s * top, y, -l + 0.075],
          [s * top, gateY, -l + 0.075],
          [s * x, gateY, -l],
          '#dfdfdf',
        );
      }
    } else {
      blank(apron, gateY, x, crease, x);
      blank(apron, crease, x, y, top);
    }
    if (gateY > baseY) blank(bumper, baseY, x, gateY, x);
    const bumperY = baseY + 0.071;
    part(end > 0 ? 'bumperFront' : 'bumperRear').trim.panel(
      0,
      bumperY,
      end * (l + 0.003),
      end > 0 ? '+z' : '-z',
      x * 1.81,
      0.12,
      white,
    );
    const face = end > 0 ? '+z' : '-z',
      z = end * (l + 0.006);
    const lensZ = racing ? end * (l - 0.0065) : z;
    if (near) {
      // Two-level bumper pressing with a broad rubber pad. The ends wrap back into the quarter panels.
      const padY = baseY + 0.1;
      bumper.lit.box(0, padY, end * (l - 0.07), 1.91 * x, 0.145, 0.154, iron);
      for (const side of sides)
        bumper.lit.box(side * x * 0.68, padY + 0.012, end * (l - 0.041), x * 0.47, 0.087, 0.105, ink);
      if (end > 0) {
        endPanel.lit.panel(0, y - 0.19, end * (l + 0.002), face, x * 1.87, 0.231, ink);
        for (const side of sides)
          endPanel.lit.panel(side * x * 0.66, y - 0.183, end * (l + 0.004), face, x * 0.55, 0.192, iron);
      }
      if (end < 0 && f === 'pickup') {
        // Fluted tailgate skin, pressed handle and compact vertical combination lamps.
        for (const dy of [0.13, 0.22])
          apron.paint.panel(0, y - dy, -l - 0.004, '-z', pickupGateHalfWidth * 1.76, 0.036, '#d5d5d5');
        apron.lit.panel(0, y - 0.066, -l - 0.012, '-z', 0.23, 0.055, ink);
      }
    }
    for (const s of sides) {
      const main = end > 0 ? 'head' : 'brake',
        lampX = pickupRear ? (pickupGateHalfWidth + top) / 2 : x * 0.64,
        lampWidth = pickupRear ? top - pickupGateHalfWidth - 0.02 : x * 0.48,
        yLamp = y - (pickupRear ? 0.093 : 0.18),
        broken = damage === 'wrecked' || (damage === 'dented' && end < 0 && s > 0),
        base = broken ? body.lit : body.lights[main]!;
      base.panel(
        s * lampX,
        yLamp,
        lensZ + end * 0.017,
        face,
        lampWidth,
        pickupRear ? 0.112 : Math.min(0.16, y * 0.19),
        broken ? ink : '#bebebe',
      );
      if (!far && !broken) {
        for (const offset of [-0.23, 0.09])
          base.panel(
            s * (lampX + lampWidth * offset),
            yLamp + 0.018,
            lensZ + end * 0.019,
            face,
            lampWidth * 0.27,
            0.052,
            white,
          );
      }
      if (damage !== 'wrecked') {
        body.lights[s > 0 ? 'indicatorLeft' : 'indicatorRight']!.panel(
          s * (pickupRear ? lampX : x * 0.8),
          yLamp - 0.11,
          lensZ + end * 0.017,
          face,
          pickupRear ? lampWidth : x * 0.18,
          0.049,
          '#e6e6e6',
        );
        if (end < 0)
          body.lights.reverse!.panel(
            s * (pickupRear ? lampX : x * 0.43),
            pickupRear ? yLamp - 0.181 : yLamp,
            z,
            face,
            pickupRear ? lampWidth : x * 0.12,
            pickupRear ? 0.047 : 0.089,
            '#cccccc',
          );
      }
    }
    if (!far) {
      if (end > 0 && (f === 'pickup' || f === 'parcel')) {
        endPanel.lit.box(0, y - 0.25, z - end * 0.035, x * 1.76, 0.28, 0.092, iron);
        endPanel.lit.panel(0, y - 0.23, z + end * 0.013, face, x * 0.86, 0.18, ink);
        for (let i = -3; i <= 3; i++)
          endPanel.lit.panel(i * x * 0.105, y - 0.23, z + end * 0.015, face, 0.036, 0.152, bright);
      }
      if (end < 0 && f === 'cruiser')
        endPanel.trim.panel(0, y - 0.18, z - end * 0.002, face, x * 1.8, 0.225, white);
      if (end < 0 && f === 'hatch') {
        // A recessed dark lamp carrier, lift handle and stamped fold read from the race chase camera.
        endPanel.lit.panel(0, y - 0.18, z - end * 0.002, face, x * 1.85, 0.235, ink);
        endPanel.lit.panel(0, y - 0.34, z, face, 0.25, 0.046, iron);
        endPanel.paint.quad(
          [-x * 0.84, y - 0.4, z],
          [x * 0.84, y - 0.4, z],
          [x * 0.73, y - 0.46, z],
          [-x * 0.73, y - 0.46, z],
          inside,
          '#bcbcbc',
        );
      }
      endPanel.lit.panel(0, y - 0.18, z, face, x * 0.68, 0.19, ink);
      if (end > 0)
        for (const dy of [-0.061, 0.004, 0.068])
          endPanel.lit.panel(0, y - 0.18 + dy, z + end * 0.002, face, x * 0.63, 0.019, iron);
      else endPanel.lit.panel(0, y - 0.18, z - 0.002, face, 0.31, 0.118, '#f3dbb4');
    }
  }
  const roofAt = (u: number) =>
    shell.roof +
    (f === 'bus'
      ? 0.65 * Math.min(1, Math.max(0, (-0.15 - u) / 0.17)) - 0.11 * Math.max(0, (-u - 0.88) / 0.12)
      : 0);
  const topZ = (u: number) => backTop + ((u - back) * (frontTop - backTop)) / (front - back);
  const foot = (s: number, u: number): Vec3 => [s * deckWidth(u), waist(u), u * l];
  const head = (s: number, u: number): Vec3 => [s * shell.eave * w, roofAt(u), topZ(u) * l];
  function pane(
    q: Quad,
    surface: Surfaces,
    kind: 'side' | 'rear' | 'windscreen',
    pillar: number,
    upper = 0.91,
  ) {
    const points: Quad = [
      uv(q, pillar, kind === 'side' ? 0.18 : 0.095),
      uv(q, 1 - pillar, kind === 'side' ? 0.18 : 0.095),
      uv(q, 1 - pillar, upper),
      uv(q, pillar, upper),
    ];
    const interior: Vec3 = [0, waist(0), ((back + front) * l) / 2];
    if (far) {
      surface.glass.quad(...q, interior, tint);
      return;
    }
    for (let i = 0; i < 4; i++)
      surface.paint.quad(q[i], q[(i + 1) % 4], points[(i + 1) % 4], points[i], interior, white);
    if (damage !== 'wrecked') surface.glass.quad(...points, interior, tint);
    if (near && damage !== 'wrecked') {
      // The deeper upper glass tint and square gasket read across the whole vehicle.
      const stripe = (u: number, v: number): Vec3 => {
        const p = uv(points, u, v);
        return [
          p[0] + (kind === 'side' ? 0.002 * Math.sign(q[0][0]) : 0),
          p[1],
          p[2] + (kind === 'windscreen' ? 0.002 : kind === 'rear' ? -0.002 : 0),
        ];
      };
      surface.glass.quad(stripe(0, 0.78), stripe(1, 0.78), stripe(1, 1), stripe(0, 1), interior, '#43616c');
    }
    if (near) {
      surface.windows.push({ kind, corners: points });
      const outer: Vec3 =
        kind === 'side' ? [Math.sign(q[0][0]) * w * 3, 1, 0] : [0, 1, kind === 'rear' ? -l * 2 : l * 2];
      const lining = (p: Vec3): Vec3 => [
        p[0] * (kind === 'side' ? 0.96 : 0.995),
        p[1] - 0.012,
        p[2] + (kind === 'rear' ? 0.032 : kind === 'windscreen' ? -0.04 : 0),
      ];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        surface.lit.quad(lining(q[i]), lining(q[j]), lining(points[j]), lining(points[i]), outer, '#596369');
        surface.lit.quad(lining(points[i]), lining(points[j]), points[j], points[i], outer, ink);
      }
    }
  }
  const cabEdges = breakAt([
    back,
    front,
    ...(f === 'bus' ? [-0.72, -0.54, -0.32, -0.15, 0.02, 0.32, 0.6] : [f === 'hatch' ? -0.42 : d.split / l]),
    ...(near ? doors.filter((p) => p.side).flatMap((p) => [p.rear / l, p.front / l]) : []),
  ]).filter((u) => u >= back - 0.00001 && u <= front + 0.00001);
  for (let i = 1; i < cabEdges.length; i++) {
    const a = cabEdges[i - 1],
      b = cabEdges[i],
      u = (a + b) / 2;
    for (const s of sides) {
      const surface = wall(u, s);
      if (f === 'bus' && s < 0 && sideDoor(u, s) && !far) {
        const z = u * l,
          span = (b - a) * l,
          sideX = Math.abs(foot(s, u)[0]);
        for (const half of [-1, 1]) {
          const cz = z + half * span * 0.25;
          surface.lit.box(-sideX - 0.02, (roofAt(u) + 0.25) / 2, cz, 0.1, roofAt(u) - 0.26, span * 0.49, ink);
          surface.glass.panel(-sideX - 0.071, 1.69, cz, '-x', span * 0.4, 1.65, tint);
        }
      } else
        pane(
          [foot(s, a), foot(s, b), head(s, b), head(s, a)],
          surface,
          'side',
          Math.min(0.42, (f === 'hatch' && i === 1 ? 0.16 : 0.065) / ((b - a) * l)),
          f === 'bus' ? 0.81 : 0.85,
        );
    }
    if (near)
      for (const s of sides) {
        const surface = wall(u, s);
        if (f === 'bus' && s < 0 && sideDoor(u, s)) continue;
        const p = (u: number, y: number): Vec3 => [s * deckWidth(u) * 0.957, y, u * l];
        const lower = cabinFloor(d) - 0.025;
        surface.lit.quad(
          p(a, lower),
          p(b, lower),
          p(b, waist(b)),
          p(a, waist(a)),
          [s * w * 2, lower, u * l],
          ink,
        );
        if (sideDoor(u, s) && (b - a) * l > 0.4)
          surface.lit.box(
            s * (deckWidth(u) * 0.94),
            waist(u) - 0.2,
            u * l,
            0.105,
            0.067,
            Math.min(0.48, (b - a) * l * 0.72),
            '#51616a',
          );
      }
    if (near) {
      const e = (s: number, u: number): Vec3 => {
        const p = head(s, u);
        return [p[0], p[1] - 0.032, p[2]];
      };
      body.lit.quad(e(-1, a), e(1, a), e(1, b), e(-1, b), [0, 5, 0], '#b7b3a2');
    }
    const roof = f === 'bus' || (f === 'hatch' && !racing) ? body.trim : body.paint;
    roof.quad(head(-1, a), head(1, a), head(1, b), head(-1, b), inside, white);
    if (racing && (d.pixel.pattern === 'rally' || d.pixel.pattern === 'twinStripes') && !far) {
      const stripe = (x: number, u: number): Vec3 => [x * w, roofAt(u) + 0.006, topZ(u) * l];
      for (const side of sides)
        body.trim.quad(
          stripe(side * 0.12, a),
          stripe(side * 0.32, a),
          stripe(side * 0.32, b),
          stripe(side * 0.12, b),
          inside,
          white,
        );
    }
  }
  for (const [u, kind] of [
    [back, 'rear'],
    [front, 'windscreen'],
  ] as const) {
    const s = u === back ? -1 : 1;
    const surface = kind === 'rear' && f === 'hatch' ? part('tailgate') : body;
    pane(
      [foot(-s, u), foot(s, u), head(s, u), head(-s, u)],
      surface,
      kind,
      s > 0 ? 0.029 : f === 'hatch' || f === 'bus' ? 0.17 : 0.07,
      f === 'bus' ? (s > 0 ? 0.77 : 0.83) : 0.915,
    );
  }
  if (near) {
    const half = w * 0.885,
      start = back * l + 0.014,
      end = front * l - 0.014;
    const floorPanel = (left: number, right: number, rear: number, nose: number) =>
      body.lit.box(
        (left + right) / 2,
        cabinFloor(d) - 0.05,
        (rear + nose) / 2,
        right - left,
        0.1,
        nose - rear,
        f === 'bus' ? '#687477' : '#424f52',
      );
    // Leave the tread opening clear below both sliding doors. The centre aisle and
    // the driver's pedestal remain level with the rest of the saloon.
    if (f === 'bus') {
      let rear = start;
      for (const door of [...doors].sort((a, b) => a.rear - b.rear)) {
        if (door.rear > rear) floorPanel(-half, half, rear, door.rear - 0.001);
        floorPanel(-w * 0.56, half, door.rear + 0.001, door.front - 0.001);
        rear = door.front + 0.001;
      }
      if (rear < end) floorPanel(-half, half, rear, end);
    } else floorPanel(-half, half, start, end);
  }
  // The pressed floor closes the underside from bumper to bumper and connects the axle wells.
  body.lit.panel(
    0,
    d.clearance + 0.008,
    f === 'bus' ? l * 0.122 : f === 'hatch' ? l * 0.13 : 0,
    '-y',
    w * 1.33,
    d.length * (f === 'bus' ? 0.875 : f === 'hatch' ? 0.855 : 1) - 0.055,
    ink,
  );
  if (near) {
    // Close the scuttle from the instrument fascia to the lower windscreen seal.
    const rear = d.seatZ[0] + 0.48 + (f === 'bus' ? 0.05 : 0.25),
      dashHalfWidth = w * (f === 'bus' ? 0.65 : 0.86);
    body.lit.quad(
      [-dashHalfWidth, d.seatY + 0.5, rear],
      [dashHalfWidth, d.seatY + 0.5, rear],
      foot(1, front),
      foot(-1, front),
      [0, 0, front * l],
      ink,
    );
  }
  roadEquipment();
  if (damage === 'wrecked' && panels.has('doorFL')) {
    const torn = panels.get('doorFL')!;
    for (const shape of [torn.paint, torn.lit, torn.glass, torn.trim]) {
      shape.positions.length = shape.normals.length = shape.colors.length = 0;
    }
    torn.windows.length = 0;
  }
  return true;

  function roadEquipment() {
    const rr = part('roofGear'),
      cargoY = d.radius * 1.62;
    // The rack feet sit on the roof skin. Only fitted accessories emit triangles.
    if (d.addOns.includes('roofRack') || d.pixel.roof === 'rack') {
      const z = ((backTop + frontTop) * l) / 2,
        depth = (frontTop - backTop) * l * 0.68,
        y = shell.roof;
      for (const s of sides) {
        if (far) continue;
        for (const end of sides)
          rr.lit.box(s * w * 0.53, y + 0.036, z + end * depth * 0.4, 0.067, 0.079, 0.094, ink);
        rr.lit.box(s * w * 0.53, y + 0.086, z, 0.065, 0.055, depth, iron);
      }
    }
    if (f === 'hatch' && (d.pixel.spoiler ?? (racing ? 'wing' : 'none')) !== 'none') {
      const lip = d.pixel.spoiler === 'lip';
      const top = racing && !lip ? 1.708 : shell.roof + (lip ? 0.045 : 0.19);
      const z = Math.max(backTop * l + 0.03, -l + 0.239);
      const leaf = part('tailgate');
      for (const side of sides)
        leaf.lit.box(
          side * w * 0.58,
          (top + shell.roof) / 2 - 0.023,
          z,
          0.09,
          top - shell.roof + 0.042,
          0.115,
          ink,
        );
      leaf.lit.box(
        0,
        top - 0.041,
        z - 0.076,
        racing && !lip ? 2 * w - 0.035 : w * 1.86,
        0.082,
        lip ? 0.19 : 0.31,
        ink,
      );
      if (racing && !lip && !far)
        for (const side of sides)
          leaf.trim.box(side * (w - 0.022), top - 0.07, z - 0.066, 0.044, 0.14, 0.318, white);
    }
    if (near && f !== 'bus') {
      // Pressed boot and bonnet surfaces have a broad horizontal landing and a short vertical return.
      if (front < 0.84) {
        const a = front + 0.023,
          b = 0.91;
        const hood = part('bonnet'),
          paint = f === 'cruiser' ? hood.trim : hood.paint;
        const plate = (side: number, u: number, lift: number): Vec3 => [
          side * deckWidth(u) * (f === 'pickup' ? 0.74 : 0.67),
          waist(u) + lift,
          u * l,
        ];
        const low = -0.048,
          high = f === 'pickup' ? 0.069 : 0.041;
        paint.quad(
          plate(-1, a, high),
          plate(1, a, high),
          plate(1, b, high),
          plate(-1, b, high),
          inside,
          white,
        );
        paint.quad(
          plate(-1, a, low),
          plate(1, a, low),
          plate(1, a, high),
          plate(-1, a, high),
          [0, 0, b * l],
          white,
        );
        for (const side of sides)
          paint.quad(
            plate(side, a, low),
            plate(side, b, low),
            plate(side, b, high),
            plate(side, a, high),
            inside,
            '#cacaca',
          );
        paint.quad(
          plate(-1, b, low),
          plate(1, b, low),
          plate(1, b, high),
          plate(-1, b, high),
          inside,
          '#dedede',
        );
        if (racing && (d.pixel.pattern === 'rally' || d.pixel.pattern === 'twinStripes'))
          for (const side of sides) {
            const stripe = (x: number, u: number): Vec3 => [side * x * w, waist(u) + high + 0.002, u * l];
            hood.trim.quad(stripe(0.12, a), stripe(0.32, a), stripe(0.32, b), stripe(0.12, b), inside, white);
          }
      }
      const roof = f === 'hatch' && !racing ? body.trim : body.paint;
      const span = (frontTop - backTop) * l;
      roof.box(
        0,
        shell.roof - 0.034,
        ((frontTop + backTop) * l) / 2,
        2 * w * shell.eave + 0.035,
        0.076,
        span + 0.034,
        white,
      );
    }
    if (f === 'pickup') {
      const end = -l * 0.82,
        start = back * l;
      if (far)
        for (const axle of [-d.base / 2, d.base / 2]) {
          const width = d.width + d.trackOffset + 0.002;
          body.lit.panel(0, d.radius, axle, '+y', width, 0.13, iron);
          body.lit.panel(0, d.radius - 0.04, axle + 0.066, '+z', width, 0.088, ink);
        }

      const bedY = (u: number) =>
        cargoY + Math.max(0, Math.min(1, (-0.82 - u) / 0.18)) * (tailHingeY + 0.035 - cargoY);
      // Inner bed walls follow the stepside shoulders. The tailgate alone hinges down.
      for (let i = 1; i < shell.sides.length; i++) {
        const a = shell.sides[i - 1][0],
          b = Math.min(back, shell.sides[i][0]);
        if (a >= back) break;
        const board = (u: number, side: number): Vec3 => [deckWidth(u) * side, bedY(u), u * l];
        body.lit.quad(
          board(a, -1),
          board(a, 1),
          board(b, 1),
          board(b, -1),
          [0, cargoY - 0.2, ((a + b) * l) / 2],
          '#8c6d50',
        );
        for (const s of sides) {
          const p = (n: number, h: number): Vec3 => [s * deckWidth(n), h, n * l];
          body.paint.quad(
            p(a, bedY(a)),
            p(b, bedY(b)),
            p(b, waist(b)),
            p(a, waist(a)),
            [s * w * 1.15, 1, 0],
            white,
          );
        }
      }
      body.paint.quad(
        [-deckWidth(back), cargoY, start],
        [deckWidth(back), cargoY, start],
        foot(1, back),
        foot(-1, back),
        [0, 1, start + 0.3],
        white,
      );
      if (!far) {
        // Raised wheel tubs leave clearance for the body to squat over the fixed rear axle.
        for (const side of sides) {
          const wheelZ = -d.base / 2,
            r = d.radius;
          const tub = [
            [-1.08, cargoY - 0.008],
            [-0.69, r * 2 + 0.27],
            [0.69, r * 2 + 0.27],
            [1.08, cargoY - 0.008],
          ];
          for (let i = 1; i < tub.length; i++) {
            const surface = (point: number[], outer: boolean, bottom = false): Vec3 => {
              const z = wheelZ + point[0] * r;
              return [side * (outer ? deckWidth(z / l) : w * 0.71), bottom ? cargoY - 0.012 : point[1], z];
            };
            const a = tub[i - 1],
              b = tub[i];
            body.paint.quad(
              surface(a, false),
              surface(a, true),
              surface(b, true),
              surface(b, false),
              [side * w * 0.7, cargoY - 0.04, wheelZ + ((a[0] + b[0]) * r) / 2],
              '#dddddd',
            );
            body.paint.quad(
              surface(a, false, true),
              surface(b, false, true),
              surface(b, false),
              surface(a, false),
              [side * w, cargoY, wheelZ],
              '#cacaca',
            );
          }
        }
        for (let n = -3; n <= 3; n++)
          body.lit.box(
            n * w * 0.179,
            cargoY + 0.002,
            (start + end) / 2,
            w * 0.012,
            0.008,
            start - end - 0.05,
            iron,
          );
        part('tailgate').lit.box(
          0,
          (waist(-1) + tailHingeY) / 2,
          -l + 0.033,
          pickupGateHalfWidth * 2 - 0.012,
          waist(-1) - tailHingeY,
          0.065,
          '#926f54',
        );
      }
      if (d.addOns.includes('rollBar')) {
        const z = -0.855,
          y = 2.722;
        if (far) {
          for (const side of sides)
            rr.lit.quad(
              [side * 0.74, cargoY, z],
              [side * 0.79, cargoY, z],
              [side * 0.73, y - 0.08, z],
              [side * 0.67, y - 0.08, z],
              [0, 1, z - 0.3],
              iron,
            );
          rr.lit.panel(0, y - 0.048, z + 0.004, '+z', 1.44, 0.127, ink);
        }
        if (!far)
          for (const s of sides)
            rr.lit.beam([s * 0.77, cargoY, z - 0.054], [s * 0.7, y - 0.11, z], 0.076, iron);
        if (!far) rr.lit.box(0, y - 0.105, z, 1.44, 0.08, 0.085, ink);
        for (const x of [-0.47, -0.16, 0.16, 0.47]) {
          if (!far) rr.lit.box(x, y - 0.005, z - 0.016, 0.19, 0.14, 0.1, ink);
          if (damage !== 'wrecked') {
            rr.lights.head!.panel(x, y, z + 0.035, '+z', 0.16, 0.103, white);
            if (near) rr.flare('head', [x, y, z + 0.035], [0, 0, 1], 0.16);
          }
        }
      }
    }
    if (f === 'parcel') parcelBox(d, body, part, back, far, near);
    if (f === 'bus')
      busEquipment(
        d,
        doors,
        body,
        rr,
        damage,
        far,
        near,
        [foot(-1, front), foot(1, front), head(1, front), head(-1, front)],
        wide,
      );
    if (f === 'cruiser' && d.addOns.includes('lightBar')) {
      const y = shell.roof + 0.069;
      rr.lit.box(0, y - 0.027, -0.075, 1.16, 0.093, 0.238, ink);
      for (const s of sides) {
        const lens = damage === 'wrecked' ? rr.lit : rr.lights[s > 0 ? 'beaconA' : 'beaconB']!;
        lens.box(s * 0.329, y + 0.039, -0.075, 0.46, 0.115, 0.226, damage === 'wrecked' ? ink : '#e4e4e4');
      }
    }
    if (near && f !== 'bus')
      for (const door of doors.filter((p) => p.side)) {
        const z = Math.max(back * l + 0.08, door.rear + 0.15);
        if (z >= front * l) continue;
        part(door.name).lit.box(door.side * wide(z / l), waist(z / l) - 0.18, z, 0.032, 0.044, 0.14, iron);
      }
    if (!far) {
      for (const s of sides) {
        // Conform the lettering to the actual facet. At a door gap the print travels on its own leaf.
        const text = d.words ?? (f === 'cruiser' ? 'POLICE' : (d.pixel.number ?? ''));
        if (!text || (detail && (text.length > 6 || d.pixel.coarsePrint)) || f === 'bus' || f === 'parcel')
          continue;
        const length = Math.min(1.36, 0.058 * textWidth(text));
        const surfaceAt = (z: number, y: number): Vec3 => [s * (wide(z / l) + 0.004), y, z];
        const y = f === 'cruiser' ? 0.51 : d.belt - 0.31,
          cz = f === 'pickup' ? 0.79 : 0;
        const q: Quad = [
          surfaceAt(cz + (s * length) / 2, y),
          surfaceAt(cz - (s * length) / 2, y),
          surfaceAt(cz - (s * length) / 2, y + 0.23),
          surfaceAt(cz + (s * length) / 2, y + 0.23),
        ];
        const tw = textWidth(text);
        eachTextTexel(text, (x, row) => {
          const pt = (i: number, j: number) => {
            const p = uv(q, i / tw, j / 5);
            return surfaceAt(p[2], p[1]);
          };
          wall(uv(q, (x + 0.5) / tw, 0.5)[2] / l, s).lit.quad(
            pt(x, row),
            pt(x + 1, row),
            pt(x + 1, row + 1),
            pt(x, row + 1),
            inside,
            bright,
          );
        });
      }
    }
  }
}
