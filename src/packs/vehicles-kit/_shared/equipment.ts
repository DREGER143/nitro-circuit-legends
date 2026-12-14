import { hasStreetCasting } from "./street-castings";
import type { Vec3 } from "./modeling";
import type { Design } from "./design";
import { mix } from "./body-surfaces";

// A local, asymmetric field affects the leading corner and splits the bumper line.
export function dentPoint(design: Design, x: number, y: number, z: number): Vec3 {
  const side = Math.max(0, Math.min(1, (x / design.width + 0.12) * 2)),
    nose = Math.max(0, Math.min(1, (z - design.length * 0.245) / (design.length * 0.24)));
  // Ease into the dent over its first centimetre. This keeps adjoining paint rectangles
  // flush where one edge crosses the fold and the next edge is still flat.
  const onset = Math.min(1, nose * design.length * .24 / .01);
  const frontProfile = side * nose * nose;
  const bumper =
    Math.max(0, Math.min(1, (design.clearance + 0.36 - y) / 0.17)) *
    Math.max(0, Math.min(1, (z - design.length * 0.44) / (design.length * 0.04)));
  // Sheet steel lifts behind the impact while the leading corner collapses.
  // Restrict the ridge to the upper panel so the lower bumper still hangs freely.
  const upper = Math.max(0, Math.min(1, (y - design.nose + 0.14) / 0.2));
  const ridge = Math.max(0, 1 - Math.abs(nose - 0.635) / 0.31);
  const fold = side * (0.045 * Math.sin(nose * Math.PI * 2) + upper * ridge * 0.385);
  return [
    x - frontProfile * mix(0.145, 0.025, bumper),
    y + fold * onset * onset - frontProfile * mix(0.158, 0.195, bumper),
    z + frontProfile * mix(-0.54, hasStreetCasting(design.id) ? -0.04 : 0.13, bumper)
  ];
}
