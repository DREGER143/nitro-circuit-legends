import { Shape, SEED, col, defineAsset, flag, num, random, sel, str, val, type Vec3 } from "./_shared/modeling";
import { mix, triFlat } from "./_shared/forms";
import { beam, choose, cream, extrusion, finish, guardrail, ink, red, silver, steel } from "./_shared/track";

// A triangular footprint gives each figure a broad shoulder line and a narrower back.
// The whole seated figure, including its top and the hairline, costs fourteen faces.
function figure(
  s: Shape,
  x: number,
  y: number,
  z: number,
  height: number,
  lean: number,
  shirt: string,
  skin: string,
  hair: string,
): void {
  const bust = (
    low: number,
    high: number,
    w0: number,
    w1: number,
    d: number,
    dx: number,
    base: string,
    top: string,
    offset: number,
  ) => {
    const ring = (yy: number, w: number, xx: number): Vec3[] => [
      [xx - w / 2, yy, z + d * 0.46],
      [xx + w / 2, yy, z + d * 0.46],
      [xx, yy, z - d * 0.55],
    ];
    const b = ring(low, w0, x + offset),
      t = ring(high, w1, x + offset + dx),
      inside: Vec3 = [x + offset + dx / 2, (low + high) / 2, z];
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3;
      const left = j === 2 ? top : base,
        right = k === 2 ? top : base;
      triFlat(s, b[j], b[k], t[k], inside, base, base, right);
      triFlat(s, b[j], t[k], t[j], inside, base, right, left);
    }
    s.tri(t[0], t[1], t[2], inside, top);
  };
  bust(y, y + height, 0.41, 0.57, 0.35, lean, shirt, mix(shirt, cream, 0.09), 0);
  bust(y + height, y + height + 0.255, 0.22, 0.245, 0.23, 0, skin, hair, lean);
}
export const { info, create } = defineAsset({
  id: "track-grandstand",
  title: "Track Grandstand",
  summary: "Cantilevered racing pavilion with stepped spectator banks and two-tone roof blades.",
  tags: ["racing", "circuit", "grandstand"],
  parameters: {
    length: num("Length", 36, 16, 64, 1, "size", "m"),
    rows: num("Rows", 10, 6, 14, 1),
    seatColor: col("Seats", red),
    finish: sel("Weathering", "standard", ["standard", "snow", "steel"]),
    roofColor: col("Canopy", cream),
    cheer: flag("Standing crowd", false),
    forecourt: flag("Paved spectator walk", false),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      length = val(v, "length"),
      rows = Math.round(val(v, "rows")),
      seat = str(v, "seatColor"),
      roof = str(v, "roofColor"),
      rand = random(val(v, "seed"));
    const snow = v.finish === "snow", dark = v.finish === "steel", bulbs = new Shape();
    const depth = rows * 0.8,
      front = depth / 2,
      back = -front,
      height = rows * 0.42,
      bays = Math.max(2, Math.round(length / 8)),
      bay = (length - 1) / bays;
    if (v.forecourt) {
      s.box(0, 0.024, front + 1.9, length + 1, 0.09, 3.8, snow ? "#d2e0e7" : dark ? "#565157" : "#b8ad98", true);
      for (let k = 0; k <= bays; k++) {
        const x = (k - bays / 2) * bay;
        s.box(x, 0.074, front + 1.92, 0.055, 0.008, 3.66, "#827c70");
      }
    }
    const skins = ["#ab6a4b", "#deb08c", "#91573d", "#ecc5a7"],
      shirts = ["#7caabb", "#ece1c7", "#426375", "#dea84e", "#569a93", "#e4c79f", seat];
    const spectators: {
      x: number;
      y: number;
      z: number;
      top: number;
      lean: number;
      shirt: string;
      skin: string;
      hair: string;
      order: number;
    }[] = [];
    for (let r = 0; r < rows; r++) {
      const y = (r + 1) * 0.42,
        z = front - (r + 0.5) * 0.8;
      s.box(0, y / 2, z, length, y, 0.8, dark ? "#434952" : "#afa99c", true);
      for (let k = 0; k < bays; k++) {
        const x = (k + 0.5 - bays / 2) * bay,
          w = bay - 0.96;
        s.box(x, y + 0.13, z - 0.04, w, 0.22, 0.41, seat);
        s.box(x, y + 0.22, z - 0.22, w, 0.23, 0.095, mix(seat, ink, 0.2));
        // Keep distinct shoulders and bare heads even in the highest-capacity seating arrangement.
        const count = Math.max(2, Math.floor(w / 0.85));
        for (let i = 0; i < count; i++) {
          const px = x + ((i + 0.5) / count - 0.5) * w + (rand() - 0.5) * 0.16,
            lean = (rand() - 0.5) * 0.1;
          spectators.push({
            x: px,
            y: y + 0.22,
            z,
            top: 0.42 + rand() * 0.11,
            lean,
            shirt: choose(shirts, rand),
            skin: choose(skins, rand),
            hair: choose(["#654433", "#3d3837", "#ad8960"], rand),
            order: rand(),
          });
        }
        s.box(x - bay / 2 + 0.17, y + 0.085, z - 0.2, 0.71, 0.17, 0.4, cream, true);
      }
    }
    for (const sign of [-1, 1]) {
      extrusion(
        s,
        sign * (length / 2 - 0.08),
        0.17,
        [
          [front, 0],
          [front, 0.67],
          [back, height + 0.46],
          [back, 0],
        ],
        "#c7bcad",
      );
      beam(s, [(sign * length) / 2, 0.75, front], [(sign * length) / 2, height + 0.54, back], 0.071, red);
    }
    guardrail(s, -length / 2, length / 2, 0.02, front + 0.2);
    const rearY = height + 2.22,
      noseY = rearY + 0.92,
      nose = front - 0.6;
    for (let k = 0; k <= bays; k++) {
      const x = (k - bays / 2) * bay;
      s.box(x, rearY / 2, back - 0.18, 0.27, rearY, 0.33, steel);
      beam(s, [x, rearY - 1.25, back - 0.18], [x, noseY - 0.12, nose], 0.12, silver);
      beam(s, [x, rearY - 1.25, back - 0.18], [x, rearY + 0.3, back - 1.25], 0.105, silver);
      if (k === bays) continue;
      if (dark) bulbs.box(x + bay / 2, noseY - 0.18, nose + 0.04, bay * 0.72, 0.23, 0.16, "#ff963d");
      if (snow) for (const u of [0.22, 0.61, 0.79]) {
        const icicle = x + bay * u, y = noseY + 0.56 * (1 - Math.abs(2 * u - 1));
        s.tube([icicle, y, nose + 0.08], [icicle, y - 0.5 - u * 0.47, nose + 0.08], 0.12, 0, 4, "#c8e8f4");
      }
      const left = x - 0.15,
        right = x + bay - 0.15;
      // Folded sheet with a shallow ridge, dark soffit, contrasting leading edge.
      for (const half of [0, 1]) {
        const lo = half ? (left + right) / 2 : left,
          hi = half ? right : (left + right) / 2;
        const rise = 0.56,
          dy0 = half ? rise : 0,
          dy1 = half ? 0 : rise;
        const p: Vec3[] = [
          [lo, rearY + dy0, back - 1.3],
          [hi, rearY + dy1, back - 1.3],
          [hi, noseY + dy1, nose],
          [lo, noseY + dy0, nose],
        ];
        const q: Vec3[] = p.map(([px, py, pz]) => [px, py - 0.27, pz]);
        s.quad(p[0], p[1], p[2], p[3], [lo, 0, 0], half ? roof : mix(roof, silver, 0.12));
        s.quad(q[0], q[1], q[2], q[3], [lo, noseY + 2, 0], silver);
        for (let j = 0; j < 4; j++) {
          const n = (j + 1) % 4;
          s.quad(p[j], p[n], q[n], q[j], [(lo + hi) / 2, rearY, 0], j === 2 ? seat : steel);
        }
      }
    }
    // Reserve the full structure first. Deterministic thinning leaves aisles and a few vacant spots.
    const capacity = Math.max(0, Math.floor(((7000 * length) / 36 - s.triangles) / (v.cheer ? 17 : 14)));
    const crowd = new Shape();
    spectators.sort((left, right) => left.order - right.order);
    for (const person of spectators.slice(0, Math.min(capacity, Math.round(spectators.length * 0.91)))) {
      if (v.cheer) {
        // The trousers stay at the seat as the spectator straightens. The seated torso covers them at rest.
        const { x, y, z } = person;
        const knee: Vec3 = [x, y + 0.43, z], centre: Vec3 = [x, y + 0.1, z];
        const legs: Vec3[] = [[x - 0.17, y - 0.05, z + 0.12], [x + 0.17, y - 0.05, z + 0.12], [x, y - 0.05, z - 0.14]];
        for (let j = 0; j < 3; j++) s.tri(legs[j], legs[(j + 1) % 3], knee, centre, "#414b53");
      }
      figure(crowd, person.x, person.y, person.z, person.top, person.lean, person.shirt, person.skin, person.hair);
    }
    finish(a, s);
    if (dark) a.unlit(a.root, bulbs);
    finish(a, crowd, a.part("crowd"));
  },
});
