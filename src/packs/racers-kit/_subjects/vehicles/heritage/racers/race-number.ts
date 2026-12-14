// Surface-mounted number; the back is flush to the socket and +Z faces the audience.
import { defineAsset, sel, num, type V } from "./_shared/modeling";
import { digit } from "./_shared/numbers";
export const { info, create } = defineAsset(
  "race-number",
  "Race Number",
  "White enamel number plates for the starting grid.",
  {
    number: num("Number", 1, 1, 8, 1),
    shape: sel("Shape", ["board", "roundel"]),
    size: num("Size (m)", 0.32, 0.1, 1, 0.01),
  },
  (a, v) => {
    const size = Number(v.size),
      radius = size / 2,
      board = v.shape === "board";
    const outline = board
      ? Array.from({ length: 4 }, (_, corner) => {
          const start = (corner * Math.PI) / 2,
            x = 0.74 * Math.sign(Math.cos(start + Math.PI / 4)),
            y = 0.74 * Math.sign(Math.sin(start + Math.PI / 4));
          return [0, 1, 2].map((j) => [
            x + 0.26 * Math.cos(start + (j * Math.PI) / 4),
            y + 0.26 * Math.sin(start + (j * Math.PI) / 4),
          ]);
        }).flat()
      : Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);
    const rings = [
      [0, 0.975],
      [0.009, 1],
      [0.023, 0.966],
      [0.023, 0.92],
    ].map(([z, r]) => outline.map(([x, y]) => [x * r * radius, y * r * radius, z * size] as V));
    // A flat enamel face and a thin graphite keyline remain distinct against light cars.
    a.fixed.face([...rings[0]].reverse(), "#454c54");
    a.fixed.shell([rings[0], rings[1], rings[2]], () => "#59626a", false);
    a.fixed.shell([rings[2], rings[3]], () => "#454c54", false);
    a.fixed.face(rings[3], "#fffdf4");
    for (const side of [-1, 1]) {
      const x = side * size * 0.36;
      a.fixed.turn([x, 0, size * 0.024], [0, 0, 1], [
        [0, size * 0.024, "#465259"], [size * 0.006, size * 0.019, "#bcaa80"],
      ], 6);
    }
    digit(a.fixed, Number(v.number), [0, 0, size * 0.026], size * (board ? 0.69 : 0.65), "#151922");
  },
);
