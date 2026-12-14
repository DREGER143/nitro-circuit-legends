import { Shape, defineAsset, num, sel, str, val } from "./_shared/modeling";
import { chair, gondola, ropeHeight } from "./_shared/gondola";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-cable-pylon", title: "Alpine Aerial Tramway", summary: "Paired lattice pylons, sagging haul ropes and two counter-running gondolas.",
  tags: ["alpine", "landmark"], parameters: { carrier: sel("Carrier", "gondola", ["gondola", "chair"]), span: num("Pylon spacing", 65, 25, 180, 0.01), height: num("Cable height", 20, 17, 44, 0.01) },
  build(a, v) {
    const s = new Shape(), half = val(v, "span") / 2, height = val(v, "height"), steel = "#405869";
    for (const sign of [-1, 1]) {
      const x = sign * half, h = ropeHeight(sign, height);
      s.box(x, -4.2, 0, 3.7, 10, 4.8, "#818b90");
      for (const front of [-1, 1]) {
        const z = front * 1.65;
        for (const side of [-1, 1]) s.beam([x + side * 1.53, -0.3, z], [x + side * 0.52, h, z * 0.45], 0.39, steel);
        for (let k = 0; k < 4; k++) {
          const bottom = k / 4, top = (k + 1) / 4, dx = (t: number) => 1.53 - t * 1.01;
          for (const side of [-1, 1]) s.beam([x + side * dx(bottom), bottom * h, z * (1 - 0.55 * bottom)],
            [x - side * dx(top), top * h, z * (1 - 0.55 * top)], 0.21, "#627c88");
        }
      }
      s.box(x, h - 0.32, 0, 2.8, 0.8, 8.8, steel);
      for (const z of [-3.75, 3.75]) {
        s.box(x, h, z, 3.25, 0.38, 0.88, "#ce5739");
        s.beam([x, h - 2.65, 0], [x, h - 0.4, z], 0.32, steel);
      }
    }
    const cars = a.part("tram");
    for (const side of [-1, 1]) {
      const z = side * 3.75;
      for (let i = 0; i < 12; i++) {
        const u = i / 6 - 1, w = (i + 1) / 6 - 1;
        s.beam([half * u, ropeHeight(u, height), z], [half * w, ropeHeight(w, height), z], 0.16, "#374856");
      }
      const u = side * 0.33;
      a.lit(a.part(side < 0 ? "valley-car" : "summit-car", cars, half * u, ropeHeight(u, height), z),
        str(v, "carrier") === "chair" ? chair(side) : gondola(side < 0 ? "#c6343b" : "#ed8332"));
    }
    finish(a, s);
  },
});
