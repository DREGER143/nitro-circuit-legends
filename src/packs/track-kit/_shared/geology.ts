import { Shape, shade, type Vec3 } from "./modeling";
import { mix, stone, triFlat } from "./forms";

export function sandstone(rock: string): string[] {
  return [
    mix(rock, "#713d39", 0.52),
    mix(rock, "#cb764d", 0.28),
    shade(rock, 0.81),
    mix(rock, "#f2b878", 0.48),
    mix(rock, "#a45238", 0.3),
    mix(rock, "#edb577", 0.68),
    mix(rock, "#9c6047", 0.32),
  ];
}
/** A continuous radially fluted cliff. The same erosion channels pass through every sediment bed. */
export type Bed = readonly [elevation: number, radius: number, tone: number];
export function outcrop(
  s: Shape,
  x: number,
  z: number,
  rx: number,
  rz: number,
  h: number,
  beds: Bed[],
  tones: string[],
  sides: number,
  rand: () => number,
  flute = 0.13,
  embed = 0,
): void {
  const spin = rand() * Math.PI,
    phase = rand() * 6.28,
    tilt = (rand() - 0.5) * 0.07;
  const rim = Array.from({ length: sides }, (_, j) => {
    const t = spin + (2 * Math.PI * (j + (rand() - 0.5) * 0.36)) / sides;
    const rough = 0.97 + 0.1 * Math.sin(3 * t + phase) + 0.067 * Math.cos(5 * t - phase) + (rand() - 0.5) * 0.08;
    return {
      t,
      rough,
      channel: j % 3 === 1 ? 1 - flute * (0.8 + rand() * 0.4) : 1,
      fault: 0.023 * Math.cos(2 * t + phase) + tilt * Math.sin(t),
      light: 0.93 + rand() * 0.1,
    };
  });
  const rings = beds.map(([e, r]) =>
    rim.map(({ t, rough, channel, fault }): Vec3 => {
      const strength = Math.min(1, e * 8) * (e > 0.92 ? 0.42 : 1),
        reach = r * rough * (1 + (channel - 1) * strength);
      return [
        x + rx * (Math.cos(t) * reach + 0.065 * Math.sin(e * 3 + phase) * e),
        e === 0 ? -embed : h * (e + fault * Math.min(e * 8, 1) * Math.min((1 - e) * 9, 1)),
        z + rz * (Math.sin(t) * reach + 0.09 * Math.sin(e * 3.3) * e),
      ];
    }),
  );
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides,
        A = rings[i][j],
        B = rings[i][k],
        C = rings[i + 1][k],
        D = rings[i + 1][j];
      const t = (rim[j].t + (k === 0 ? rim[0].t + Math.PI * 2 : rim[k].t)) / 2;
      // A point just behind the facet keeps overhangs, recessed seams and apron faces outward.
      const inside: Vec3 = [
        (A[0] + C[0]) / 2 - rx * Math.cos(t) * 0.18,
        (A[1] + C[1]) / 2,
        (A[2] + C[2]) / 2 - rz * Math.sin(t) * 0.18,
      ];
      const tone = shade(tones[beds[i][2]], rim[j].light),
        high = shade(tone, 1.04);
      triFlat(s, A, B, C, inside, tone, tone, high);
      triFlat(s, A, C, D, inside, tone, high, high);
    }
  const ring = rings.at(-1)!,
    last = beds.at(-1)!,
    cap = tones[last[2]];
  for (let j = 0; j < sides; j++)
    s.tri(ring[j], ring[(j + 1) % sides], [x, h * last[0], z], [x, 0, z], shade(cap, 0.98 + 0.025 * rim[j].light));
}
export function talus(s: Shape, x: number, z: number, r: number, tones: string[], rand: () => number): void {
  stone(
    s,
    x,
    r * 0.22,
    z,
    r,
    r * 0.49,
    r * (0.6 + rand() * 0.28),
    tones[0],
    tones[1],
    tones[3],
    rand,
    5,
    0.32,
    rand() * 3,
  );
}
