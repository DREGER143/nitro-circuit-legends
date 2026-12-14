import { type Part, type V, rubber, trim, steel } from "./modeling";
// The sidewall, bead, dished rim and hub form one continuous turned surface.
export function tyre(p: Part, r: number, width: number, side: number, near: boolean, knobs: boolean) {
  const h = width / 2,
    n = near ? 16 : 8;
  if (knobs && near) {
    // The tread itself alternates high shoulders and deep valleys; no floating tread blocks.
    const stations = [
      [-h, 0.78],
      [-h * 0.74, 1],
      [h * 0.74, 1],
      [h, 0.78],
    ];
    const rings = stations.map(([x, scale], j) =>
      Array.from({ length: 32 }, (_, i) => {
        const t = (i * Math.PI) / 16,
          valley = (i + (j === 2 ? 1 : 0)) % 4 === 2;
        const radius = r * scale * (valley && (j === 1 || j === 2) ? 0.88 : 1);
        return [x, Math.cos(t) * radius, Math.sin(t) * radius] as V;
      }),
    );
    p.shell(rings, (_, i) => (i < 0 ? trim : rubber));
    p.turn(
      [side * h, 0, 0],
      [side, 0, 0],
      [
        [0.001, 0.62 * r, steel],
        [0.004, 0.51 * r, trim],
        [0.002, 0.28 * r, steel],
      ],
      8,
    );
    return;
  }
  const tread = r;
  const profile: [number, number, string][] = near
    ? [
        [-h, 0.74 * r, trim],
        [-h * 0.9, 0.9 * r, rubber],
        [-h * 0.68, tread, "#24272c"],
        [h * 0.7, tread, rubber],
        [h, 0.88 * r, "#30333a"],
        [h, 0.62 * r, "#9299a0"],
        [h * 0.83, 0.51 * r, trim],
        [h * 0.86, 0.27 * r, steel],
        [h, 0.19 * r, trim],
      ]
    : [
        [-h, r, rubber],
        [h * 0.78, r, rubber],
        [h, 0.83 * r, trim],
        [h, 0.48 * r, "#68717c"],
      ];
  p.turn([0, 0, 0], [side, 0, 0], profile, n);
  if (near) {
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5,
        y = Math.cos(a),
        z = Math.sin(a);
      // Recessed wheel centre with cast spokes behind the rim lip.
      const spoke = (rad: number, skew: number): V => [
        side * h * 0.93,
        (y * rad - z * skew) * r,
        (z * rad + y * skew) * r,
      ];
      const points = [spoke(0.235, -0.061), spoke(0.51, -0.013), spoke(0.51, 0.064), spoke(0.235, 0.047)];
      p.face(side === 1 ? points : points.reverse(), "#9aa3ac");
    }
  }
}
