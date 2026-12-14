import { Shape, defineAsset, sel, str, col } from "./_shared/modeling";
import { skiJump } from "./_shared/ski-jump";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-chalet", title: "Alpine Chalet", summary: "A timber gable, snow cap and shuttered windows; the hotel adds balcony floors.",
  tags: ["alpine", "village"], parameters: { kind: sel("Building", "chalet", ["chalet", "hotel", "skate hut", "timing hut", "jump lodge"]), trim: col("Shutters", "#a33832"), siding: col("Siding", "#eddac0") },
  build(a, v) {
    const s = new Shape(), kind = str(v, "kind"), trim = str(v, "trim");
    if (kind === "jump lodge") { finish(a, skiJump(trim)); return; }
    const hotel = kind === "hotel", hut = kind === "skate hut" || kind === "timing hut";
    const w = hotel ? 17 : hut ? 5 : 8, d = hotel ? 13 : hut ? 4.5 : 7, floors = hotel ? 3 : hut ? 1 : 2;
    const h = floors * 2.5, gable = w * 0.34, wood = "#784630";
    s.box(0, -0.65, 0, w + 0.25, 2.2, d + 0.25, "#8c8379");
    s.box(0, h / 2, 0, w, h, d, kind === "skate hut" ? "#a04e39" : str(v, "siding"));
    s.slab([[-w / 2, -0.6], [w / 2, -0.6], [0, gable]], -d / 2, d / 2, wood, 0, h);
    const e = w / 2 + 0.82, roof = (x: number) => h + gable - Math.abs(x) * gable / (w / 2);
    for (const sign of [-1, 1]) {
      const edge = sign * e;
      const midX = edge / 2, midY = roof(midX) + 0.185;
      s.slab([[-midX, roof(0) - midY], [edge - midX, roof(edge) - midY],
        [edge - midX, roof(edge) + 0.37 - midY], [-midX, roof(0) + 0.37 - midY]],
        -d / 2 - 0.86, d / 2 + 0.86, "#e9f5fa", midX, midY);
    }
    s.box(-w * 0.23, roof(w * 0.23) + 0.65, -d * 0.2, 0.88, 2.4, 0.96, "#88594f");
    const bays = hotel ? 6 : hut ? 2 : 3;
    for (const side of [-1, 1]) for (let f = 0; f < floors; f++) {
      const y = 1.5 + f * 2.5, face = side * (d / 2 + 0.04);
      for (let i = 0; i < bays; i++) {
        const x = w * ((i + 0.5) / bays - 0.5);
        s.box(x, y, face, 1.69, 1.16, 0.14, trim);
        s.box(x, y, face + side * 0.08, 0.97, 1.12, 0.12, i % 3 ? "#efc685" : "#83b2bc");
        s.box(x, y, face + side * 0.16, 0.08, 1.12, 0.065, wood);
      }
      if (f > 0) {
        s.box(0, y - 1.2, face + side * 0.5, w + 0.4, 0.21, 1.34, wood);
        s.box(0, y - 0.4, face + side * 1.08, w + 0.35, 0.19, 0.19, wood);
        for (let j = 0; j <= bays * 3; j++) s.box(w * (j / (bays * 3) - 0.5), y - 0.79, face + side * 1.08, 0.19, 0.75, 0.14, wood);
      }
    }
    for (const side of [-1, 1]) {
      s.box(0, h + gable * 0.29, side * (d / 2 + 0.035), w * 0.16, gable * 0.32, 0.1, "#b4c9c4");
      for (let f = 0; f < floors; f++) {
        s.box(side * w / 2, f * 2.5 + 0.2, 0, 0.18, 0.22, d, wood);
        for (const z of [-0.24 * d, 0.24 * d]) {
          s.box(side * (w / 2 + 0.03), f * 2.5 + 1.55, z, 0.13, 1, 1.38, trim);
          s.box(side * (w / 2 + 0.12), f * 2.5 + 1.55, z, 0.09, 0.91, 0.88, "#91b6bb");
        }
      }
    }
    s.box(0, 1, d / 2 + 0.18, 1.12, 1.98, 0.18, wood);
    if (kind === "timing hut") {
      // Double-faced timing clock and a cloth race banner mounted beside the booth.
      for (const side of [-1, 1]) {
        const z = side * (d / 2 + 0.27);
        s.box(0, 3.05, z, 3.6, 0.93, 0.12, "#253746");
        for (const x of [-1.03, -0.46, 0.46, 1.03]) {
          for (const y of [2.79, 3.31]) s.box(x, y, z + side * 0.07, 0.33, 0.075, 0.04, "#ffcf60");
          for (const dx of [-0.16, 0.16]) s.box(x + dx, 3.05, z + side * 0.07, 0.07, 0.55, 0.04, "#ffcf60");
        }
        for (const y of [2.91, 3.18]) s.box(0, y, z + side * 0.07, 0.095, 0.095, 0.04, "#ffcf60");
      }
      s.box(-3.9, 2.85, 0, 0.12, 6.2, 0.12, wood);
      s.slab([[-3.84, 5.8], [-2.68, 5.65], [-2.68, 3.22], [-3.84, 2.72]], -0.05, 0.05, trim);
    }
    if (kind === "skate hut") {
      s.box(0, 0.18, d / 2 + 2.2, 3, 0.35, 4.4, "#98785b");
      for (const x of [-1.32, 1.32]) s.box(x, -0.35, d / 2 + 4.2, 0.25, 2.6, 0.25, wood);
      for (const x of [-2, -1.65]) s.beam([x, 0.3, d / 2 + 0.9], [x + 0.22, 2.6, d / 2 + 0.2], 0.17, "#467f99");
    }
    finish(a, s);
  },
});
