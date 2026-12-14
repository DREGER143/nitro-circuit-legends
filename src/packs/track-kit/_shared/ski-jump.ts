import { Shape } from "./modeling";
import { pennant } from "./track";

/** A judges' cabin overlooks the high start platform. The inrun flattens at the takeoff lip. */
export function skiJump(trim: string) {
  const s = new Shape(), timber = "#725345", rail = "#ae493b";
  const stations = [[-17, 12], [-12, 12], [-4, 7], [5, 3.1], [12, 2.65], [17, 2.95]];
  for (let k = 0; k < stations.length; k++) {
    const [x, y] = stations[k];
    for (const z of [-1.8, 1.8]) {
      s.beam([x, -3.8, z], [x, y, z], 0.48, timber);
      if (k) {
        const [prev, h] = stations[k - 1];
        s.beam([prev, h - 0.34, z], [x, y - 0.34, z], 0.55, timber);
        s.beam([prev, 0, z], [x, y - 0.62, z], 0.28, "#987455");
        s.beam([prev, h + 0.54, z], [x, y + 0.54, z], 0.16, rail);
        s.beam([x, y - 0.2, z], [x, y + 0.65, z], 0.12, rail);
      }
    }
    if (!k) continue;
    const [prev, h] = stations[k - 1];
    s.slab([[prev, h], [x, y], [x, y - 0.44], [prev, h - 0.44]], -2, 2, "#e3f0f6");
    for (const z of [-0.32, 0.32]) s.beam([prev, h + 0.01, z], [x, y + 0.01, z], 0.085, "#92abbc");
  }
  s.box(-14.55, 13.35, 0, 4.2, 2.65, 3.4, trim);
  s.box(-14.55, 14, 0, 4.25, 0.85, 3.45, "#426473");
  s.box(-14.55, 14.88, 0, 4.85, 0.42, 4.12, "#f6f3ea");
  for (const [x, y] of [stations[0], stations[2], stations[5]]) {
    s.beam([x, y, -1.85], [x, y + 3.55, -1.85], 0.12, timber);
    pennant(s, x, y + 3.5, -1.85, 1.9, 1.15, trim, 0.45);
  }
  return s;
}
