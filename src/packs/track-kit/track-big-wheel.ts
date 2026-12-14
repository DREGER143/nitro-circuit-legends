import { Shape, defineAsset } from "./_shared/modeling";
import { cream, finish, steel } from "./_shared/track";
import { rim } from "./_shared/wheel";

export const { info, create } = defineAsset({
  id: "track-big-wheel",
  title: "Track Big Wheel",
  summary: "Forty-metre fairground wheel with twin lattice rims and sixteen glazed gondolas.",
  tags: ["racing", "circuit", "landmark"],
  parameters: {},
  build(a) {
    const s = new Shape(),
      y = 22,
      r = 17.5;
    const stand = new Shape(), spin = a.part("spin", a.root, 0, y, 0);
    stand.box(0, 0.45, 0, 20, 1.6, 11, "#56747b");
    for (const face of [-1, 1]) {
      const z = face * 2;
      rim(s, y, z, r, 0.72, 0.56, "#d94c3f", 32);
      rim(s, y, z, r - 2.1, 0.34, 0.38, cream, 20);
      for (const side of [-1, 1]) {
        stand.beam([side * 8.9, 1, face * 4.7], [0, y, face * 2.8], 1.18, "#23888b");
      }
      for (let j = 0; j < 16; j++) {
        const t = (j * Math.PI) / 8,
          x = r * Math.cos(t),
          h = y + r * Math.sin(t);
        s.tube([0, y, z], [x, h, z], 0.15, 0.2, 4, cream, false);
        s.beam(
          [x, h, z],
          [(r - 2) * Math.cos(t + Math.PI / 8), y + (r - 2) * Math.sin(t + Math.PI / 8), z],
          0.27,
          cream,
        );
        if (face < 0) continue;
        const paint = ["#dd493d", "#eeb440", "#269398", "#396f9d"][j % 4];
        s.beam([x, h, -2], [x, h, 2], 0.39, steel);
        const cab = new Shape();
        cab.box(0, -0.78, 0, 0.24, 1.55, 0.27, steel);
        cab.taper(0, 0, 1.8, 2.3, -3.7, 0, 0, 2.7, 3.1, -2.6, paint);
        cab.box(0, -2.13, 0, 2.32, 0.96, 2.76, "#547d91");
        cab.box(0, -1.57, 0, 2.8, 0.24, 3.16, cream);
        finish(a, cab, a.part(`cabin-${j}`, spin, x, h - y, 0));
      }
    }
    s.tube([0, y, -3.4], [0, y, 3.4], 1.85, 1.85, 16, "#e9ae3b");
    s.transformFrom(0, 0, -y, 0);
    finish(a, s, spin);
    finish(a, stand);
  },
});
