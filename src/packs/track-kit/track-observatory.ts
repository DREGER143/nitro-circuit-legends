import { Shape, defineAsset } from "./_shared/modeling";
import { lathe } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-observatory", title: "Caldera Observatory", summary: "A pale segmented telescope dome, instrument slit and amber-lit rim station.",
  tags: ["volcano", "landmark"], parameters: {},
  build(a) {
    const s = new Shape(), lamps = new Shape();
    lathe(s, 0, 0, [[-6, 9.6], [1, 9.6], [1.5, 8.5], [6.5, 8.5], [7, 9.3]], 18, "#6b737b");
    lathe(s, 0, 0, [[7, 9.2], [10.3, 8.55], [13.4, 6.45], [15.2, 3.8], [16, 0.8]], 18, "#c1c8c7", true, false);
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI / 14, b = (i + 1) * Math.PI / 14;
      for (const side of [-1, 1]) s.beam([side * 1.0, 7.1 + 9 * Math.sin(a), 9.3 * Math.cos(a)],
        [side * 1.0, 7.1 + 9 * Math.sin(b), 9.3 * Math.cos(b)], 0.44, "#3a4452");
    }
    s.box(-10, 1.2, -2, 10, 6, 9, "#59606b");
    s.box(-10, 4.2, -2, 11, 0.42, 9.8, "#adb1aa");
    for (let i = 0; i < 4; i++) lamps.box(-14 + i * 2.2, 2.4, 2.54, 1.55, 1, 0.11, "#ffc57e");
    s.beam([-11, 4.4, -3], [-11, 17.5, -3], 0.26, "#828a93");
    lamps.blob(-11, 17.6, -3, 0.56, 0.56, 0.56, "#ff592a");
    finish(a, s);
    a.unlit(a.root, lamps);
  },
});
